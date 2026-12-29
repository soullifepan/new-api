package model

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestWalletBatchMarkerEnqueueDuringFlushDoesNotOrphanMarker(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true

	u := createReserveTestUser(t, 100)
	ok, err := TryReserveUserQuota(u.Id, 10)
	require.NoError(t, err)
	require.True(t, ok)

	fired := false
	const cb = "test:wallet_marker_enqueue_in_window"
	require.NoError(t, DB.Callback().Update().Before("gorm:update").Register(cb, func(tx *gorm.DB) {
		if fired || tx.Statement.Table != "wallet_batch_markers" {
			return
		}
		fired = true
		ok, err := TryReserveUserQuota(u.Id, 5)
		t.Logf("reserve inside window: ok=%v err=%v", ok, err)
	}))
	t.Cleanup(func() {
		_ = DB.Callback().Update().Remove(cb)
	})

	require.NoError(t, batchUpdate())
	require.NoError(t, DB.Callback().Update().Remove(cb))
	require.True(t, fired)
	for range 3 {
		require.NoError(t, batchUpdate())
	}

	var n int64
	DB.Model(&WalletBatchMarker{}).Where("user_id = ?", u.Id).Count(&n)
	_, pending := walletBatchUserPendingDelta(u.Id)
	ok, err = TryReserveUserQuota(u.Id, 1)
	t.Logf("db quota=%d own markers=%d pending=%v next reserve ok=%v err=%v", getUserQuotaFromDB(t, u.Id), n, pending, ok, err)
	require.NoError(t, err, "user wedged by orphaned own marker")
	require.True(t, ok)
}

func TestWalletBatchMarkerUncertainPreservesDeltaAndMarker(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true

	u := createReserveTestUser(t, 100)
	ok, err := TryReserveUserQuota(u.Id, 10)
	require.NoError(t, err)
	require.True(t, ok)

	walletBatchUncertain.Store(u.Id, struct{}{}) // state after a lost COMMIT ack with a marked delta queued
	require.NoError(t, batchUpdate())

	_, pending := walletBatchUserPendingDelta(u.Id)
	var markerCount int64
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("user_id = ? AND instance_id = ?", u.Id, walletBatchInstanceID).Count(&markerCount).Error)
	t.Logf("db quota=%d pending=%v markers=%d", getUserQuotaFromDB(t, u.Id), pending, markerCount)
	require.True(t, pending || getUserQuotaFromDB(t, u.Id) == 90, "delta silently discarded")
	require.Equal(t, int64(1), markerCount, "marker must be retained while user is uncertain")
}

func TestWalletBatchMarkerSettlementDuringFlushNotWedged(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true

	u := createReserveTestUser(t, 100)
	ok, err := TryReserveUserQuota(u.Id, 50)
	require.NoError(t, err)
	require.True(t, ok)

	fired := false
	const cb = "test:wallet_marker_settle_in_window"
	require.NoError(t, DB.Callback().Update().Before("gorm:update").Register(cb, func(tx *gorm.DB) {
		if fired || tx.Statement.Table != "wallet_batch_markers" {
			return
		}
		fired = true
		t.Logf("settle in window err=%v", SettleWalletQuota(u.Id, 5, nil))
	}))
	t.Cleanup(func() {
		_ = DB.Callback().Update().Remove(cb)
	})

	require.NoError(t, batchUpdate())
	require.NoError(t, DB.Callback().Update().Remove(cb))
	require.NoError(t, batchUpdate())

	err = SettleWalletQuota(u.Id, -30, nil) // refund for another in-flight request
	require.NoError(t, common.RedisDelKey(getUserCacheKey(u.Id)))
	_, cacheErr := GetUserCache(u.Id)
	t.Logf("refund err=%v; GetUserCache after miss err=%v", err, cacheErr)
	require.NoError(t, err)
	require.NoError(t, cacheErr)
}
