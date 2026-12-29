package service

import (
	"fmt"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRefreshLoginSessionIgnoresWalletBatchMarkerAndEnforcesAuthFence(t *testing.T) {
	useTestSessionSecret(t)
	user := setupAuthSessionTestDB(t)
	require.NoError(t, model.DB.AutoMigrate(&model.WalletBatchMarker{}))
	serverA, clientA, _, _ := useIndependentAuthSessionRedis(t)
	common.RDB = clientA
	previousBatchUpdate := common.BatchUpdateEnabled
	common.BatchUpdateEnabled = true
	t.Cleanup(func() { common.BatchUpdateEnabled = previousBatchUpdate })

	bundle, err := CreateLoginSession(user.Id, "password", "127.0.0.1", "test-agent")
	require.NoError(t, err)

	// Plant a live WalletBatchMarker from another instance and evict user:<id> cache.
	// GetUserCache must fail with ErrWalletQuotaPending, while RefreshLoginSession succeeds.
	require.NoError(t, model.DB.Create(&model.WalletBatchMarker{
		UserID:     user.Id,
		InstanceID: "live-peer-instance",
		UpdatedAt:  time.Now().Unix(),
	}).Error)
	serverA.Del(fmt.Sprintf("user:%d", user.Id))

	_, err = model.GetUserCache(user.Id)
	require.ErrorIs(t, err, model.ErrWalletQuotaPending)

	refreshed, refreshedUser, err := RefreshLoginSession(bundle.RefreshToken, bundle.Session.SID, "127.0.0.1", "test-agent")
	require.NoError(t, err)
	require.NotNil(t, refreshed)
	require.NotNil(t, refreshedUser)
	assert.Equal(t, user.Id, refreshedUser.Id)
	assert.NotEqual(t, bundle.RefreshToken, refreshed.RefreshToken)

	// A pending Redis auth fence above DB AuthVersion must fail closed.
	require.NoError(t, model.SetUserAuthVersionFence(user.Id, user.AuthVersion+1))
	_, _, err = RefreshLoginSession(refreshed.RefreshToken, refreshed.Session.SID, "127.0.0.1", "test-agent")
	assert.ErrorIs(t, err, model.ErrUserAuthCachePending)

	// Once AuthVersion is bumped in DB, refresh must reject and revoke the session.
	_, err = model.BumpUserAuthVersion(user.Id)
	require.NoError(t, err)
	_, _, err = RefreshLoginSession(refreshed.RefreshToken, refreshed.Session.SID, "127.0.0.1", "test-agent")
	assert.ErrorIs(t, err, ErrLoginSessionRevoked)
}

func TestRefreshLoginSessionDegradesToDBWhenRedisUnavailable(t *testing.T) {
	useTestSessionSecret(t)
	user := setupAuthSessionTestDB(t)
	serverA, clientA, serverB, clientB := useIndependentAuthSessionRedis(t)
	common.RDB = clientA

	bundle, err := CreateLoginSession(user.Id, "password", "127.0.0.1", "test-agent")
	require.NoError(t, err)

	// Simulate Redis transport outage while RedisEnabled remains true.
	serverA.Close()

	// RefreshLoginSession must degrade to DB check and succeed rather than 500.
	refreshed, refreshedUser, err := RefreshLoginSession(bundle.RefreshToken, bundle.Session.SID, "127.0.0.2", "test-agent")
	require.NoError(t, err)
	require.NotNil(t, refreshed)
	require.NotNil(t, refreshedUser)
	assert.Equal(t, user.Id, refreshedUser.Id)
	assert.NotEqual(t, bundle.RefreshToken, refreshed.RefreshToken)

	// With Redis still down, a DB AuthVersion change must still reject and revoke.
	require.NoError(t, model.DB.Model(&model.User{}).Where("id = ?", user.Id).Update("auth_version", user.AuthVersion+1).Error)
	_, _, err = RefreshLoginSession(refreshed.RefreshToken, refreshed.Session.SID, "127.0.0.2", "test-agent")
	assert.ErrorIs(t, err, ErrLoginSessionRevoked)

	// With Redis down, a disabled user in DB must still be rejected.
	disabledUser := &model.User{
		Username:    "disabled-fallback-user",
		Password:    "unused-password-hash",
		Role:        common.RoleCommonUser,
		Status:      common.UserStatusEnabled,
		Group:       "default",
		AuthVersion: 1,
		AffCode:     "disabled-fallback-aff",
	}
	require.NoError(t, model.DB.Create(disabledUser).Error)
	disabledBundle, err := CreateLoginSession(disabledUser.Id, "password", "127.0.0.1", "test-agent")
	require.NoError(t, err)
	require.NoError(t, model.DB.Model(&model.User{}).Where("id = ?", disabledUser.Id).Update("status", common.UserStatusDisabled).Error)
	_, _, err = RefreshLoginSession(disabledBundle.RefreshToken, disabledBundle.Session.SID, "127.0.0.2", "test-agent")
	assert.ErrorIs(t, err, ErrLoginSessionRevoked)

	// When Redis is healthy, a committed version floor > DB AuthVersion must still reject.
	common.RDB = clientB
	healthyUser := &model.User{
		Username:    "healthy-redis-floor-user",
		Password:    "unused-password-hash",
		Role:        common.RoleCommonUser,
		Status:      common.UserStatusEnabled,
		Group:       "default",
		AuthVersion: 1,
		AffCode:     "healthy-redis-floor-aff",
	}
	require.NoError(t, model.DB.Create(healthyUser).Error)
	healthyBundle, err := CreateLoginSession(healthyUser.Id, "password", "127.0.0.1", "test-agent")
	require.NoError(t, err)
	require.NoError(t, serverB.Set(fmt.Sprintf("auth:user:version:{user:%d}", healthyUser.Id), "2"))
	_, _, err = RefreshLoginSession(healthyBundle.RefreshToken, healthyBundle.Session.SID, "127.0.0.2", "test-agent")
	assert.ErrorIs(t, err, model.ErrUserAuthCachePending)
}
