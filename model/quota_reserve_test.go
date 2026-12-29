package model

import (
	"bytes"
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func createReserveTestUser(t *testing.T, quota int) User {
	t.Helper()
	user := User{
		Username:    "reserve-user-" + common.GetRandomString(6),
		Password:    "unused-password-hash",
		Role:        common.RoleCommonUser,
		Status:      common.UserStatusEnabled,
		Group:       "default",
		AuthVersion: 1,
		Quota:       quota,
		AffCode:     "reserve-aff-" + common.GetRandomString(8),
	}
	require.NoError(t, DB.Create(&user).Error)
	return user
}

func createReserveTestToken(t *testing.T, remainQuota int) Token {
	t.Helper()
	token := Token{
		UserId:      1,
		Key:         "reserve-token-" + common.GetRandomString(8),
		Name:        "reserve-test",
		Status:      common.TokenStatusEnabled,
		ExpiredTime: -1,
		RemainQuota: remainQuota,
	}
	require.NoError(t, token.Insert())
	return token
}

func getUserQuotaFromDB(t *testing.T, id int) int {
	t.Helper()
	var user User
	require.NoError(t, DB.Select("quota").First(&user, id).Error)
	return user.Quota
}

func getTokenFromDB(t *testing.T, id int) Token {
	t.Helper()
	var token Token
	require.NoError(t, DB.First(&token, id).Error)
	return token
}

func batchUpdate() error { return errors.Join(flushBatch(context.Background())) }

func resetBatchUpdateTestState(t *testing.T) {
	t.Helper()
	walletBatchUncertain.Clear()
	require.NoError(t, DB.AutoMigrate(&WalletBatchMarker{}))
	require.NoError(t, DB.Exec("DELETE FROM wallet_batch_markers").Error)
	oldBatchEnabled := common.BatchUpdateEnabled
	oldTTLOverride := walletBatchMarkerLeaseTTLOverride
	oldNow := walletBatchNow
	reset := func(batch bool) {
		batchUpdateMu.Lock()
		defer batchUpdateMu.Unlock()
		common.BatchUpdateEnabled = batch
		batchUpdateStores = make(map[batchRow]batchDelta)
		writingBatch = nil
	}
	walletBatchMarkerLeaseTTLOverride = 0
	walletBatchNow = time.Now
	reset(false)
	t.Cleanup(func() {
		walletBatchUncertain.Clear()
		walletBatchMarkerLeaseTTLOverride = oldTTLOverride
		walletBatchNow = oldNow
		require.NoError(t, DB.Exec("DELETE FROM wallet_batch_markers").Error)
		reset(oldBatchEnabled)
	})
}

func TestTryReserveQuotaWithoutRedis(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)

	user := createReserveTestUser(t, 100)
	reserved, err := TryReserveUserQuota(user.Id, 60)
	require.NoError(t, err)
	assert.True(t, reserved)
	assert.Equal(t, 40, getUserQuotaFromDB(t, user.Id))

	reserved, err = TryReserveUserQuota(user.Id, 41)
	require.NoError(t, err)
	assert.False(t, reserved)
	assert.Equal(t, 40, getUserQuotaFromDB(t, user.Id))

	token := createReserveTestToken(t, 80)
	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 25, false)
	require.NoError(t, err)
	assert.True(t, reserved)
	reloaded := getTokenFromDB(t, token.Id)
	assert.Equal(t, 55, reloaded.RemainQuota)
	assert.Equal(t, 25, reloaded.UsedQuota)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 56, false)
	require.NoError(t, err)
	assert.False(t, reserved)
	assert.Equal(t, 55, getTokenFromDB(t, token.Id).RemainQuota)
}

func TestRedisBatchReserveNeverFallsBackToStaleDatabaseBalance(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true

	user := createReserveTestUser(t, 10)
	reserved, err := TryReserveUserQuota(user.Id, 8)
	require.NoError(t, err)
	assert.True(t, reserved)
	assert.Equal(t, 10, getUserQuotaFromDB(t, user.Id), "batch delta is not flushed yet")

	reserved, err = TryReserveUserQuota(user.Id, 3)
	require.NoError(t, err)
	assert.False(t, reserved, "stale DB balance must not authorize a second spend")
	cachedUser, err := GetUserCache(user.Id)
	require.NoError(t, err)
	assert.Equal(t, 2, cachedUser.Quota)

	token := createReserveTestToken(t, 9)
	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 7, false)
	require.NoError(t, err)
	assert.True(t, reserved)
	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 3, false)
	require.NoError(t, err)
	assert.False(t, reserved)
	assert.Equal(t, 9, getTokenFromDB(t, token.Id).RemainQuota)

	require.NoError(t, batchUpdate())
	assert.Equal(t, 2, getUserQuotaFromDB(t, user.Id))
	reloadedToken := getTokenFromDB(t, token.Id)
	assert.Equal(t, 2, reloadedToken.RemainQuota)
	assert.Equal(t, 7, reloadedToken.UsedQuota)
}

func TestRedisBatchCacheMissRebuildsUnflushedBalance(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true

	user := createReserveTestUser(t, 10)
	reserved, err := TryReserveUserQuota(user.Id, 8)
	require.NoError(t, err)
	require.True(t, reserved)
	require.Equal(t, 10, getUserQuotaFromDB(t, user.Id))

	// The cache can expire before a batch flush. Authentication
	// must recover the pending balance without restoring the stale DB quota.
	require.NoError(t, common.RedisDelKey(getUserCacheKey(user.Id)))
	cached, err := GetUserCache(user.Id)
	require.NoError(t, err)
	assert.Equal(t, 2, cached.Quota)

	reserved, err = TryReserveUserQuota(user.Id, 3)
	require.NoError(t, err)
	assert.False(t, reserved)

	require.NoError(t, batchUpdate())
	assert.Equal(t, 2, getUserQuotaFromDB(t, user.Id))

	require.NoError(t, DB.Create(&WalletBatchMarker{UserID: user.Id, InstanceID: "another-instance", UpdatedAt: time.Now().Unix()}).Error)
	require.NoError(t, common.RedisDelKey(getUserCacheKey(user.Id)))
	_, err = GetUserCache(user.Id)
	assert.ErrorIs(t, err, ErrWalletQuotaPending)

	// Regression (#8761): TryReserveUserQuota must explicitly return
	// ErrWalletQuotaPending on cache miss when hydration fails due to a peer
	// marker, and never bypass the marker or fall back to stale DB balance.
	reserved, err = TryReserveUserQuota(user.Id, 1)
	assert.False(t, reserved)
	assert.ErrorIs(t, err, ErrWalletQuotaPending)
}

func TestWalletSettlementPreservesRedisReservations(t *testing.T) {
	for _, batch := range []bool{false, true} {
		name := "direct"
		if batch {
			name = "batch"
		}
		t.Run(name, func(t *testing.T) {
			truncateTables(t)
			resetBatchUpdateTestState(t)
			useUserCacheMiniRedis(t)
			common.BatchUpdateEnabled = batch
			user := createReserveTestUser(t, 100)
			token := createReserveTestToken(t, 100)
			require.NoError(t, populateUserCache(user))
			_, err := cacheInitToken(token)
			require.NoError(t, err)
			// A reservation that has not reached this instance's queue or SQL.
			result, _, err := cacheTryReserveUserQuota(user.Id, 20)
			require.NoError(t, err)
			require.Equal(t, cacheQuotaOK, result)
			result, err = cacheTryReserveTokenQuota(token.Id, token.Key, 20)
			require.NoError(t, err)
			require.Equal(t, cacheQuotaOK, result)
			require.NoError(t, SettleWalletQuota(user.Id, 30, &SettlementToken{ID: token.Id, Key: token.Key}))
			if batch {
				assert.Equal(t, 100, getUserQuotaFromDB(t, user.Id))
				require.NoError(t, batchUpdate())
			}
			assert.Equal(t, 70, getUserQuotaFromDB(t, user.Id))
			assert.Equal(t, 70, getTokenFromDB(t, token.Id).RemainQuota)
			cachedUser, err := cacheGetUserBase(user.Id)
			require.NoError(t, err)
			cachedToken, err := cacheGetTokenByKey(token.Key)
			require.NoError(t, err)
			assert.Equal(t, 50, cachedUser.Quota)
			assert.Equal(t, 50, cachedToken.RemainQuota)
			assert.Equal(t, 50, cachedToken.UsedQuota)
		})
	}
}

func TestSettlementAfterTokenDeletion(t *testing.T) {
	truncateTables(t)
	user := createReserveTestUser(t, 100)
	token := Token{UserId: user.Id, Key: "deleted-in-flight", RemainQuota: 100}
	require.NoError(t, DB.Create(&token).Error)
	require.NoError(t, DB.Delete(&token).Error)
	require.NoError(t, SettleWalletQuota(user.Id, 40, &SettlementToken{ID: token.Id, Key: token.Key}))
	assert.Equal(t, 60, getUserQuotaFromDB(t, user.Id))
	var stored Token
	require.NoError(t, DB.Unscoped().First(&stored, token.Id).Error)
	assert.True(t, stored.DeletedAt.Valid)
	assert.Equal(t, 40, stored.UsedQuota)
}

func TestBatchUpdateAccumulatesTwoMaximumRequestCharges(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true

	user := createReserveTestUser(t, common.MaxQuota*2+100)
	require.NoError(t, DecreaseUserQuota(user.Id, common.MaxQuota, false))
	require.NoError(t, DecreaseUserQuota(user.Id, common.MaxQuota, false))

	require.NoError(t, batchUpdate())
	assert.Equal(t, 100, getUserQuotaFromDB(t, user.Id))
}

func TestBatchUpdateAccumulatorSaturatesOverflow(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true
	for _, tc := range []struct{ limit, delta int }{{math.MaxInt, 1}, {math.MinInt, -1}} {
		user := createReserveTestUser(t, 0)
		addNewRecord(BatchUpdateTypeUserQuota, user.Id, tc.limit)
		addNewRecord(BatchUpdateTypeUserQuota, user.Id, tc.delta)
		quota, err := GetSettledUserQuota(user.Id)
		require.NoError(t, err)
		assert.Equal(t, tc.limit, quota)
	}
}

func TestReserveFallsBackToDatabaseWhenRedisIsUnavailable(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	server := useUserCacheMiniRedis(t)

	user := createReserveTestUser(t, 20)
	require.NoError(t, populateUserCache(user))
	server.Close()

	// Redis 故障时降级为数据库条件更新：服务保持可用且不会超扣。
	reserved, err := TryReserveUserQuota(user.Id, 5)
	require.NoError(t, err)
	assert.True(t, reserved)
	assert.Equal(t, 15, getUserQuotaFromDB(t, user.Id))

	reserved, err = TryReserveUserQuota(user.Id, 16)
	require.NoError(t, err)
	assert.False(t, reserved)
	assert.Equal(t, 15, getUserQuotaFromDB(t, user.Id))
}

func TestSynchronousReserveCompensatesCacheWhenPersistenceFails(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)

	user := createReserveTestUser(t, 10)
	require.NoError(t, populateUserCache(user))
	require.NoError(t, DB.Delete(&user).Error)

	reserved, err := TryReserveUserQuota(user.Id, 6)
	assert.False(t, reserved)
	assert.ErrorIs(t, err, gorm.ErrRecordNotFound)
	cached, cacheErr := cacheGetUserBase(user.Id)
	require.NoError(t, cacheErr)
	assert.Equal(t, 10, cached.Quota)

	token := createReserveTestToken(t, 12)
	_, err = GetTokenByKey(token.Key, true)
	require.NoError(t, err)
	require.NoError(t, DB.Delete(&token).Error)
	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 7, false)
	assert.False(t, reserved)
	assert.ErrorIs(t, err, gorm.ErrRecordNotFound)
	cachedToken, cacheErr := cacheGetTokenByKey(token.Key)
	require.NoError(t, cacheErr)
	assert.Equal(t, 12, cachedToken.RemainQuota)
	assert.Zero(t, cachedToken.UsedQuota)
}

func TestRejectedWalletReservationPreservesConcurrentBatchDebit(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	user := createReserveTestUser(t, 100)
	require.NoError(t, populateUserCache(user))
	// Another deployment has committed a charge outside this Redis.
	require.NoError(t, decreaseUserQuota(user.Id, 10))

	// The batch writer shares the same live counter. Its debit lands
	// between our Redis reservation and the failed conditional UPDATE.
	// Pre-create this instance's batch marker outside the SQLite single-connection
	// GORM callback so the simulated concurrent batch settlement does not block on
	// the outer UPDATE's connection.
	require.NoError(t, ensureWalletBatchMarker(user.Id))
	const callback = "test:batch_settlement_during_reservation"
	updates := DB.Callback().Update()
	require.NoError(t, updates.Before("gorm:update").Register(callback, func(tx *gorm.DB) {
		common.BatchUpdateEnabled = true
		defer func() { common.BatchUpdateEnabled = false }()
		require.NoError(t, SettleWalletQuota(user.Id, 60, nil))
	}))
	ok, err := TryReserveUserQuota(user.Id, 100)
	require.NoError(t, updates.Remove(callback))
	require.NoError(t, err)
	require.False(t, ok)
	common.BatchUpdateEnabled = true
	ok, err = TryReserveUserQuota(user.Id, 60)
	require.NoError(t, err)
	assert.False(t, ok)
	require.NoError(t, batchUpdate())
	assert.Equal(t, 30, getUserQuotaFromDB(t, user.Id))
}

func TestFailedWalletReservationDoesNotCreditReloadedBalance(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	server := useUserCacheMiniRedis(t)
	user := createReserveTestUser(t, 100)
	require.NoError(t, populateUserCache(user))

	// The replacement hash never saw the debit. Adding the reservation
	// back to it would create spendable credit after an SQL failure.
	const callback = "test:reload_wallet_before_failed_update"
	updates := DB.Callback().Update()
	require.NoError(t, updates.Before("gorm:update").Register(callback, func(tx *gorm.DB) {
		server.FlushAll()
		require.NoError(t, populateUserCache(user))
		tx.AddError(gorm.ErrInvalidTransaction)
	}))
	t.Cleanup(func() { require.NoError(t, updates.Remove(callback)) })
	ok, err := TryReserveUserQuota(user.Id, 60)
	require.ErrorIs(t, err, gorm.ErrInvalidTransaction)
	assert.False(t, ok)
	balance, err := GetUserQuota(user.Id, false)
	require.NoError(t, err)
	assert.Equal(t, 100, balance)
	assert.Equal(t, 100, getUserQuotaFromDB(t, user.Id))
}

func TestTokenCacheInitPreservesLiveQuotaAndFenceBlocksStaleSnapshot(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	server := useUserCacheMiniRedis(t)

	token := createReserveTestToken(t, 100)
	loaded, err := GetTokenByKey(token.Key, true)
	require.NoError(t, err)
	stale := *loaded

	result, err := cacheApplyTokenQuotaDelta(token.Id, token.Key, -70)
	require.NoError(t, err)
	require.Equal(t, cacheQuotaOK, result)

	// 已存在的哈希只刷新 TTL：数据库快照不得覆盖已被原子预扣的余额。
	code, err := cacheInitToken(stale)
	require.NoError(t, err)
	assert.Equal(t, 2, code)
	cached, err := cacheGetTokenByKey(token.Key)
	require.NoError(t, err)
	assert.Equal(t, 30, cached.RemainQuota)

	// 变更期间：fence 删除缓存并拦截并发读者手中的过期快照。
	require.NoError(t, invalidateTokenCacheForMutation(token.Key))
	code, err = cacheInitToken(stale)
	require.NoError(t, err)
	assert.Zero(t, code, "the pre-mutation snapshot must not be published while fenced")
	_, err = cacheGetTokenByKey(token.Key)
	assert.Error(t, err)

	// fence 过期后可重新从数据库水合。
	server.FastForward(time.Duration(tokenCacheFenceSeconds+1) * time.Second)
	fresh, err := GetTokenByKey(token.Key, false)
	require.NoError(t, err)
	assert.Equal(t, 100, fresh.RemainQuota)
	cached, err = cacheGetTokenByKey(token.Key)
	require.NoError(t, err)
	assert.Equal(t, 100, cached.RemainQuota)
}

func TestWalletTransferDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var dsn string
			switch dialect {
			case "sqlite":
				oldPath := common.SQLitePath
				common.SQLitePath = filepath.Join(t.TempDir(), "wallet-transfer.db")
				t.Cleanup(func() { common.SQLitePath = oldPath })
			case "mysql":
				dsn = os.Getenv("TEST_MYSQL_DSN")
			case "postgres":
				dsn = os.Getenv("TEST_POSTGRES_DSN")
			}
			if dialect != "sqlite" && dsn == "" {
				t.Skip("test database DSN is not configured")
			}
			t.Setenv("WALLET_TRANSFER_TEST_DSN", dsn)
			db, dbType, err := chooseDB("WALLET_TRANSFER_TEST_DSN", false)
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { _ = sqlDB.Close() })

			oldDB, oldType := DB, common.MainDatabaseType()
			oldRedis, oldBatch, oldUnit := common.RedisEnabled, common.BatchUpdateEnabled, common.QuotaPerUnit
			oldDisplay := operation_setting.GetGeneralSetting().QuotaDisplayType
			DB = db
			common.SetMainDatabaseType(dbType)
			common.RedisEnabled, common.BatchUpdateEnabled, common.QuotaPerUnit = false, false, 1
			operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
			initCol()
			t.Cleanup(func() {
				DB = oldDB
				common.SetMainDatabaseType(oldType)
				common.RedisEnabled, common.BatchUpdateEnabled, common.QuotaPerUnit = oldRedis, oldBatch, oldUnit
				operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplay
				initCol()
			})

			require.NoError(t, db.Migrator().DropTable(&WalletTransfer{}, &WalletBatchMarker{}, &User{}))
			t.Cleanup(func() { _ = db.Migrator().DropTable(&WalletTransfer{}, &WalletBatchMarker{}, &User{}) })
			require.NoError(t, db.AutoMigrate(&User{}))
			sender := createReserveTestUser(t, 250)
			recipient := createReserveTestUser(t, 0)
			// Upgrade existing users, then repeat migration to verify idempotency.
			require.NoError(t, db.AutoMigrate(&WalletTransfer{}, &WalletBatchMarker{}))
			require.NoError(t, db.AutoMigrate(&WalletTransfer{}, &WalletBatchMarker{}))
			available, err := GetTransferableWalletQuota(sender.Id)
			require.NoError(t, err)
			assert.Equal(t, 230, available)
			_, err = TransferWalletQuota(sender.Id, recipient.Id, sender.Id, common.RoleCommonUser, 231, "wallet-reserve-too-much")
			assert.ErrorIs(t, err, ErrWalletTransferInsufficient)
			transfer, err := TransferWalletQuota(sender.Id, recipient.Id, sender.Id, common.RoleCommonUser, 230, "wallet-reserve-exact")
			require.NoError(t, err)
			assert.Equal(t, 20, getUserQuotaFromDB(t, sender.Id))
			assert.Equal(t, 230, getUserQuotaFromDB(t, recipient.Id))
			again, err := TransferWalletQuota(sender.Id, recipient.Id, sender.Id, common.RoleCommonUser, 230, "wallet-reserve-exact")
			require.NoError(t, err)
			assert.Equal(t, transfer.ID, again.ID)
			assert.Error(t, db.Create(&WalletTransfer{SourceUserID: sender.Id, TargetUserID: recipient.Id, ActorUserID: sender.Id, Quota: 1, RequestID: "wallet-reserve-exact"}).Error)

			batchSource := createReserveTestUser(t, 250)
			common.BatchUpdateEnabled = true
			require.NoError(t, DecreaseUserQuota(batchSource.Id, 50, false))
			available, err = GetTransferableWalletQuota(batchSource.Id)
			require.NoError(t, err)
			assert.Zero(t, available)
			_, err = TransferWalletQuota(batchSource.Id, recipient.Id, batchSource.Id, common.RoleCommonUser, 1, "wallet-batch-pending")
			assert.ErrorIs(t, err, ErrWalletTransferUnavailable)
			batchUpdate()
			available, err = GetTransferableWalletQuota(batchSource.Id)
			require.NoError(t, err)
			assert.Equal(t, 180, available)
			_, err = TransferWalletQuota(batchSource.Id, recipient.Id, batchSource.Id, common.RoleCommonUser, 180, "wallet-batch-settled")
			require.NoError(t, err)
			assert.Equal(t, 20, getUserQuotaFromDB(t, batchSource.Id))

			common.BatchUpdateEnabled = false
			require.NoError(t, db.Migrator().DropTable(&WalletTransfer{}, &WalletBatchMarker{}, &User{}))
			require.NoError(t, db.AutoMigrate(&User{}, &WalletTransfer{}, &WalletBatchMarker{}))
			require.NoError(t, db.AutoMigrate(&User{}, &WalletTransfer{}, &WalletBatchMarker{}))
			freshSender := createReserveTestUser(t, 200)
			freshRecipient := createReserveTestUser(t, 0)
			_, err = TransferWalletQuota(freshSender.Id, freshRecipient.Id, freshSender.Id, common.RoleCommonUser, 180, "wallet-fresh-schema")
			require.NoError(t, err)
			assert.Equal(t, 20, getUserQuotaFromDB(t, freshSender.Id))

			useUserCacheMiniRedis(t)
			common.BatchUpdateEnabled = true
			batchUser := createReserveTestUser(t, 10)
			reserved, err := TryReserveUserQuota(batchUser.Id, 8)
			require.NoError(t, err)
			require.True(t, reserved)
			require.NoError(t, common.RedisDelKey(getUserCacheKey(batchUser.Id)))
			cached, err := GetUserCache(batchUser.Id)
			require.NoError(t, err)
			assert.Equal(t, 2, cached.Quota)
			batchUpdate()
			assert.Equal(t, 2, getUserQuotaFromDB(t, batchUser.Id))
		})
	}
}

func TestWalletTransferReserveWithRedisAndBatch(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	oldUnit := common.QuotaPerUnit
	oldDisplay := operation_setting.GetGeneralSetting().QuotaDisplayType
	common.QuotaPerUnit = 1
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
	t.Cleanup(func() {
		common.QuotaPerUnit = oldUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplay
	})
	require.NoError(t, DB.AutoMigrate(&WalletTransfer{}))
	t.Cleanup(func() { require.NoError(t, DB.Exec("DELETE FROM wallet_transfers").Error) })

	sender := createReserveTestUser(t, 250)
	recipient := createReserveTestUser(t, 0)
	_, err := TransferWalletQuota(sender.Id, recipient.Id, sender.Id, common.RoleCommonUser, 231, "wallet-redis-too-much")
	assert.ErrorIs(t, err, ErrWalletTransferInsufficient)
	_, err = TransferWalletQuota(sender.Id, recipient.Id, sender.Id, common.RoleCommonUser, 230, "wallet-redis-exact")
	require.NoError(t, err)
	cached, err := GetUserCache(sender.Id)
	require.NoError(t, err)
	assert.Equal(t, 20, cached.Quota)
	assert.Equal(t, 20, getUserQuotaFromDB(t, sender.Id))

	batchSender := createReserveTestUser(t, 250)
	common.BatchUpdateEnabled = true
	require.NoError(t, DecreaseUserQuota(batchSender.Id, 50, false))
	_, err = TransferWalletQuota(batchSender.Id, recipient.Id, batchSender.Id, common.RoleCommonUser, 1, "wallet-redis-batch-wait")
	assert.ErrorIs(t, err, ErrWalletTransferUnavailable)
	batchUpdate()
	_, err = TransferWalletQuota(batchSender.Id, recipient.Id, batchSender.Id, common.RoleCommonUser, 180, "wallet-redis-batch-ready")
	require.NoError(t, err)
	cached, err = GetUserCache(batchSender.Id)
	require.NoError(t, err)
	assert.Equal(t, 20, cached.Quota)
	assert.Equal(t, 20, getUserQuotaFromDB(t, batchSender.Id))
}

func TestWalletTransferReserveIsFixedUSD(t *testing.T) {
	oldUnit := common.QuotaPerUnit
	oldDisplay := operation_setting.GetGeneralSetting().QuotaDisplayType
	oldRate := operation_setting.USDExchangeRate
	t.Cleanup(func() {
		common.QuotaPerUnit = oldUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplay
		operation_setting.USDExchangeRate = oldRate
	})
	common.QuotaPerUnit = 500000
	operation_setting.USDExchangeRate = 7
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD
	reserve, err := WalletTransferReserveQuota()
	require.NoError(t, err)
	assert.Equal(t, 10000000, reserve)
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeCNY
	reserve, err = WalletTransferReserveQuota()
	require.NoError(t, err)
	assert.Equal(t, 10000000, reserve)
}

func TestWalletBatchMarkerLeaseReclaimAndShutdown(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	oldUnit := common.QuotaPerUnit
	oldDisplay := operation_setting.GetGeneralSetting().QuotaDisplayType
	oldInterval := common.BatchUpdateInterval
	common.QuotaPerUnit = 1
	common.BatchUpdateEnabled = true
	common.BatchUpdateInterval = 1
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
	t.Cleanup(func() {
		common.QuotaPerUnit = oldUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplay
		common.BatchUpdateInterval = oldInterval
	})
	require.NoError(t, DB.AutoMigrate(&WalletTransfer{}))
	t.Cleanup(func() { require.NoError(t, DB.Exec("DELETE FROM wallet_transfers").Error) })

	// Verify fixed 180s lease TTL regardless of local BatchUpdateInterval.
	assert.Equal(t, 180*time.Second, getWalletBatchMarkerLeaseTTL())

	fakeNow := time.Unix(1_700_000_000, 0)
	walletBatchNow = func() time.Time { return fakeNow }
	now := fakeNow.Unix()
	ttlSeconds := walletBatchMarkerLeaseTTLSeconds()
	recipient := createReserveTestUser(t, 0)

	var errLogBuf bytes.Buffer
	common.LogWriterMu.Lock()
	previousErrWriter := gin.DefaultErrorWriter
	gin.DefaultErrorWriter = &errLogBuf
	common.LogWriterMu.Unlock()
	t.Cleanup(func() {
		common.LogWriterMu.Lock()
		gin.DefaultErrorWriter = previousErrWriter
		common.LogWriterMu.Unlock()
	})

	// 1. D1: Legacy marker (updated_at=0) is stamped to now on first inspection and
	// kept alive (ErrWalletQuotaPending), then reclaimed only after a full TTL elapses.
	legacyUser := createReserveTestUser(t, 100)
	require.NoError(t, DB.Create(&WalletBatchMarker{
		UserID:     legacyUser.Id,
		InstanceID: "crashed-legacy-instance",
		UpdatedAt:  0,
	}).Error)
	available, err := GetTransferableWalletQuota(legacyUser.Id)
	require.NoError(t, err)
	assert.Zero(t, available, "updated_at=0 must be treated as pending before TTL elapses")
	require.NoError(t, common.RedisDelKey(getUserCacheKey(legacyUser.Id)))
	_, err = GetUserCache(legacyUser.Id)
	assert.ErrorIs(t, err, ErrWalletQuotaPending)

	var stamped WalletBatchMarker
	require.NoError(t, DB.Where("user_id = ? AND instance_id = ?", legacyUser.Id, "crashed-legacy-instance").First(&stamped).Error)
	assert.Equal(t, now, stamped.UpdatedAt, "first inspection must stamp updated_at=0 to now")

	// Advance time past full lease TTL; marker is now reclaimed and logged.
	fakeNow = fakeNow.Add(getWalletBatchMarkerLeaseTTL() + time.Second)
	now = fakeNow.Unix()
	errLogBuf.Reset()
	cached, err := GetUserCache(legacyUser.Id)
	require.NoError(t, err)
	assert.Equal(t, 100, cached.Quota)
	var remaining int64
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("user_id = ?", legacyUser.Id).Count(&remaining).Error)
	assert.Zero(t, remaining)
	assert.Contains(t, errLogBuf.String(), fmt.Sprintf("user_id=%d", legacyUser.Id))
	assert.Contains(t, errLogBuf.String(), "instance_id=crashed-legacy-instance")
	assert.Contains(t, errLogBuf.String(), "age=")

	// 2. Expired marker from another instance is reclaimed during transfer with structured log.
	expiredUser := createReserveTestUser(t, 100)
	require.NoError(t, DB.Create(&WalletBatchMarker{
		UserID:     expiredUser.Id,
		InstanceID: "crashed-expired-instance",
		UpdatedAt:  now - ttlSeconds - 5,
	}).Error)
	errLogBuf.Reset()
	_, err = TransferWalletQuota(expiredUser.Id, recipient.Id, expiredUser.Id, common.RoleCommonUser, 30, "wallet-reclaim-expired")
	require.NoError(t, err)
	assert.Equal(t, 70, getUserQuotaFromDB(t, expiredUser.Id))
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("user_id = ?", expiredUser.Id).Count(&remaining).Error)
	assert.Zero(t, remaining)
	assert.Contains(t, errLogBuf.String(), fmt.Sprintf("user_id=%d", expiredUser.Id))
	assert.Contains(t, errLogBuf.String(), "instance_id=crashed-expired-instance")

	// 3. Live marker from another instance is NOT reclaimed.
	liveUser := createReserveTestUser(t, 100)
	require.NoError(t, DB.Create(&WalletBatchMarker{
		UserID:     liveUser.Id,
		InstanceID: "live-peer-instance",
		UpdatedAt:  now,
	}).Error)
	available, err = GetTransferableWalletQuota(liveUser.Id)
	require.NoError(t, err)
	assert.Zero(t, available)
	require.NoError(t, common.RedisDelKey(getUserCacheKey(liveUser.Id)))
	_, err = GetUserCache(liveUser.Id)
	assert.ErrorIs(t, err, ErrWalletQuotaPending)
	_, err = TransferWalletQuota(liveUser.Id, recipient.Id, liveUser.Id, common.RoleCommonUser, 10, "wallet-live-peer-blocked")
	assert.ErrorIs(t, err, ErrWalletTransferUnavailable)
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("user_id = ?", liveUser.Id).Count(&remaining).Error)
	assert.Equal(t, int64(1), remaining)

	// 4. M2: Early marker reclaim during flush (RowsAffected == 0) still commits debit,
	// invalidates Redis cache, and logs a structured error.
	earlyReclaimUser := createReserveTestUser(t, 100)
	reserved, err := TryReserveUserQuota(earlyReclaimUser.Id, 25)
	require.NoError(t, err)
	require.True(t, reserved)
	require.Equal(t, 100, getUserQuotaFromDB(t, earlyReclaimUser.Id))
	// Simulate another node prematurely reclaiming our marker before flush runs.
	require.NoError(t, DB.Where("user_id = ? AND instance_id = ?", earlyReclaimUser.Id, walletBatchInstanceID).Delete(&WalletBatchMarker{}).Error)
	errLogBuf.Reset()
	batchUpdate()
	assert.Equal(t, 75, getUserQuotaFromDB(t, earlyReclaimUser.Id), "debit must still commit even when marker was reclaimed early")
	_, uncertain := walletBatchUncertain.Load(earlyReclaimUser.Id)
	assert.False(t, uncertain)
	exists, err := common.RDB.Exists(context.Background(), getUserCacheKey(earlyReclaimUser.Id)).Result()
	require.NoError(t, err)
	assert.Zero(t, exists, "user Redis cache must be invalidated after early marker reclaim")
	assert.Contains(t, errLogBuf.String(), fmt.Sprintf("user_id=%d", earlyReclaimUser.Id))
	assert.Contains(t, errLogBuf.String(), "delta=-25")

	// 5. M2 + M1: Independent heartbeat renews active markers, and FlushBatchUpdate
	// flushes pending deltas and cleans up only idle markers of this instance.
	common.BatchUpdateEnabled = true
	common.BatchUpdateInterval = 60
	walletBatchMarkerLeaseTTLOverride = 60 * time.Millisecond // heartbeat ticks every 20ms
	stopUpdater := InitBatchUpdater()

	shutdownUser := createReserveTestUser(t, 50)
	reserved, err = TryReserveUserQuota(shutdownUser.Id, 20)
	require.NoError(t, err)
	require.True(t, reserved)
	require.Equal(t, 50, getUserQuotaFromDB(t, shutdownUser.Id))

	// Set marker updated_at to the past and verify the independent heartbeat renews it.
	staleTimestamp := now - 100
	require.NoError(t, DB.Model(&WalletBatchMarker{}).
		Where("user_id = ? AND instance_id = ?", shutdownUser.Id, walletBatchInstanceID).
		UpdateColumn("updated_at", staleTimestamp).Error)
	require.Eventually(t, func() bool {
		var m WalletBatchMarker
		if err := DB.Where("user_id = ? AND instance_id = ?", shutdownUser.Id, walletBatchInstanceID).First(&m).Error; err != nil {
			return false
		}
		return m.UpdatedAt == now
	}, time.Second, 15*time.Millisecond, "independent heartbeat must renew active marker")

	// Also plant an idle leftover marker owned by this instance (no pending delta) to confirm safe cleanup.
	extraUser := createReserveTestUser(t, 10)
	require.NoError(t, DB.Create(&WalletBatchMarker{
		UserID:     extraUser.Id,
		InstanceID: walletBatchInstanceID,
		UpdatedAt:  now,
	}).Error)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	require.NoError(t, stopUpdater(ctx))
	assert.Equal(t, 30, getUserQuotaFromDB(t, shutdownUser.Id))

	var ownMarkers int64
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("instance_id = ?", walletBatchInstanceID).Count(&ownMarkers).Error)
	assert.Zero(t, ownMarkers)
	// Peer's live marker must remain untouched by this instance's shutdown cleanup.
	require.NoError(t, DB.Model(&WalletBatchMarker{}).Where("instance_id = ?", "live-peer-instance").Count(&remaining).Error)
	assert.Equal(t, int64(1), remaining)
}

func TestShutdownBatchUpdaterPreservesMarkerOnUpdateFailure(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)
	common.BatchUpdateEnabled = true
	common.BatchUpdateInterval = 60

	okUser := createReserveTestUser(t, 100)
	failUser := createReserveTestUser(t, 100)

	reserved, err := TryReserveUserQuota(okUser.Id, 10)
	require.NoError(t, err)
	require.True(t, reserved)
	reserved, err = TryReserveUserQuota(failUser.Id, 15)
	require.NoError(t, err)
	require.True(t, reserved)

	forcedErr := errors.New("forced user quota update failure")
	callbackName := "test:fail_wallet_batch_user_update"
	require.NoError(t, DB.Callback().Update().After("gorm:update").Register(callbackName, func(tx *gorm.DB) {
		if tx.Statement == nil || tx.Statement.Table != "users" {
			return
		}
		for _, v := range tx.Statement.Vars {
			if id, ok := v.(int); ok && id == failUser.Id {
				tx.AddError(forcedErr)
				return
			}
		}
	}))
	t.Cleanup(func() { _ = DB.Callback().Update().Remove(callbackName) })

	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()
	err = drainBatch(ctx)
	require.Error(t, err, "drainBatch must return non-nil error when any user fails to flush")

	// The failed user's marker MUST stay alive so cross-instance transfers remain fenced.
	var failMarkerCount int64
	require.NoError(t, DB.Model(&WalletBatchMarker{}).
		Where("user_id = ? AND instance_id = ?", failUser.Id, walletBatchInstanceID).
		Count(&failMarkerCount).Error)
	assert.Equal(t, int64(1), failMarkerCount, "marker for unflushed user must not be deleted on shutdown")
	assert.Equal(t, 100, getUserQuotaFromDB(t, failUser.Id))

	// The healthy user's delta was flushed and its marker was cleaned up.
	var okMarkerCount int64
	require.NoError(t, DB.Model(&WalletBatchMarker{}).
		Where("user_id = ? AND instance_id = ?", okUser.Id, walletBatchInstanceID).
		Count(&okMarkerCount).Error)
	assert.Zero(t, okMarkerCount)
	assert.Equal(t, 90, getUserQuotaFromDB(t, okUser.Id))
}

func TestBatchUserWriteFailureDoesNotBlockOthers(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true
	a := createReserveTestUser(t, 1000)
	b := createReserveTestUser(t, 1000)
	require.NoError(t, DB.Exec("CREATE TRIGGER reject_one BEFORE UPDATE ON users WHEN OLD.id = "+strconv.Itoa(a.Id)+" BEGIN SELECT RAISE(ABORT, 'write rejected'); END").Error)
	t.Cleanup(func() { DB.Exec("DROP TRIGGER IF EXISTS reject_one") })

	addNewRecord(BatchUpdateTypeUserQuota, a.Id, -100)
	require.Error(t, batchUpdate())
	addNewRecord(BatchUpdateTypeUserQuota, b.Id, -80)
	require.Error(t, batchUpdate())
	assert.Equal(t, 920, getUserQuotaFromDB(t, b.Id))
	quota, err := GetSettledUserQuota(a.Id)
	require.NoError(t, err)
	assert.Equal(t, 900, quota)

	require.NoError(t, DB.Exec("DROP TRIGGER reject_one").Error)
	addNewRecord(BatchUpdateTypeUserQuota, a.Id, 20)
	require.NoError(t, batchUpdate())
	assert.Equal(t, 920, getUserQuotaFromDB(t, a.Id))
	assert.Equal(t, 920, getUserQuotaFromDB(t, b.Id))
}

func TestBatchReminderAcrossFlush(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true
	user := createReserveTestUser(t, 1000)
	// Start with an empty queue. Both the first read and its retry cross a flush.
	const name = "test:flush_after_wallet_read"
	flushed := 0
	require.NoError(t, DB.Callback().Query().After("gorm:query").Register(name, func(tx *gorm.DB) {
		if tx.Statement.Table == "users" && flushed < 2 {
			flushed++
			if flushed == 1 {
				addNewRecord(BatchUpdateTypeUserQuota, user.Id, -75)
			}
			tx.AddError(batchUpdate())
			if flushed == 1 {
				addNewRecord(BatchUpdateTypeUserQuota, user.Id, -25)
			}
		}
	}))
	t.Cleanup(func() { _ = DB.Callback().Query().Remove(name) })
	balance, err := GetSettledUserQuota(user.Id)
	require.NoError(t, err)
	require.Equal(t, 2, flushed)
	assert.Equal(t, 900, balance)
}

func TestBatchShutdownInterruptsPeriodicWrite(t *testing.T) {
	resetBatchUpdateTestState(t)
	// Cancelling a transaction can discard its connection and an in-memory DB.
	original, interval := DB, common.BatchUpdateInterval
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "batch.db")), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() {
		DB, common.BatchUpdateInterval = original, interval
		_ = sqlDB.Close()
	})
	DB, common.BatchUpdateInterval = db, 1
	common.BatchUpdateEnabled = true
	require.NoError(t, db.AutoMigrate(&User{}))
	a, b := createReserveTestUser(t, 1000), createReserveTestUser(t, 1000)

	entered := make(chan struct{})
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	require.NoError(t, db.Callback().Update().Before("gorm:update").Register("test:hold_periodic_write", func(tx *gorm.DB) {
		select {
		case <-entered:
			return
		default:
			close(entered)
		}
		select {
		case <-tx.Statement.Context.Done():
			tx.AddError(tx.Statement.Context.Err())
		case <-ctx.Done():
			tx.AddError(ctx.Err())
		}
	}))
	addNewRecord(BatchUpdateTypeUserQuota, a.Id, -90)
	stop := InitBatchUpdater()
	select {
	case <-entered:
	case <-ctx.Done():
		t.Fatal("periodic write did not start")
	}
	addNewRecord(BatchUpdateTypeUserQuota, b.Id, -80)
	require.NoError(t, stop(ctx))
	assert.Equal(t, 910, getUserQuotaFromDB(t, a.Id))
	assert.Equal(t, 920, getUserQuotaFromDB(t, b.Id))
}

func TestBatchShutdownPersistsFinalCharge(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true
	user := createReserveTestUser(t, 1000)
	token := createReserveTestToken(t, 1000)
	oldInterval := common.BatchUpdateInterval
	common.BatchUpdateInterval = 3600
	t.Cleanup(func() { common.BatchUpdateInterval = oldInterval })
	stop := InitBatchUpdater()
	require.NoError(t, SettleWalletQuota(user.Id, 100, &SettlementToken{ID: token.Id, Key: token.Key}))
	require.NoError(t, DB.Delete(&token).Error)

	// A temporary wallet failure must not lose the charge or replay the token debit.
	const hook = "test:shutdown_wallet_retry"
	failures := 2
	require.NoError(t, DB.Callback().Update().Before("gorm:update").Register(hook, func(tx *gorm.DB) {
		if tx.Statement.Table == "users" && failures > 0 {
			failures--
			tx.AddError(errors.New("wallet temporarily unavailable"))
		}
	}))
	t.Cleanup(func() { _ = DB.Callback().Update().Remove(hook) })
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	require.NoError(t, stop(ctx))
	assert.Zero(t, failures)
	assert.Equal(t, 900, getUserQuotaFromDB(t, user.Id))
	var deleted Token
	require.NoError(t, DB.Unscoped().First(&deleted, token.Id).Error)
	assert.Equal(t, 900, deleted.RemainQuota)
	assert.True(t, deleted.DeletedAt.Valid)
}

func TestBatchRetriesOnlyConfirmedFailures(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	common.BatchUpdateEnabled = true
	user := createReserveTestUser(t, 1000)
	sqlDB, err := DB.DB()
	require.NoError(t, err)
	originalPool, originalStatementPool := DB.ConnPool, DB.Statement.ConnPool
	pool := &batchCommitPool{ConnPool: sqlDB}
	pool.nextCommit = func(tx *sql.Tx) error {
		if err := tx.Commit(); err != nil {
			return err
		}
		return errors.New("COMMIT succeeded but its response was lost")
	}
	DB.ConnPool, DB.Statement.ConnPool = pool, pool
	defer func() { DB.ConnPool, DB.Statement.ConnPool = originalPool, originalStatementPool }()
	addNewRecord(BatchUpdateTypeUserQuota, user.Id, -100)
	require.ErrorIs(t, batchUpdate(), ErrSettlementCommitUnknown)
	addNewRecord(BatchUpdateTypeUserQuota, user.Id, -50)
	require.NoError(t, batchUpdate())
	assert.Equal(t, 850, getUserQuotaFromDB(t, user.Id))

	// Stop the periodic writer after the update returned but before sql.Tx.Commit.
	// The debit must either commit or remain available to the shutdown flush.
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	pool.nextCommit = func(tx *sql.Tx) error {
		cancel()
		return tx.Commit()
	}
	addNewRecord(BatchUpdateTypeUserQuota, user.Id, -20)
	_, uncertain := flushBatch(ctx)
	require.NoError(t, uncertain)
	require.ErrorIs(t, ctx.Err(), context.Canceled)
	require.NoError(t, batchUpdate())
	assert.Equal(t, 830, getUserQuotaFromDB(t, user.Id))

	// A driver that could not send COMMIT reports ErrBadConn. Only this
	// confirmed failure should rejoin the queue during shutdown.
	pool.nextCommit = func(tx *sql.Tx) error {
		if err := tx.Rollback(); err != nil {
			return err
		}
		return driver.ErrBadConn
	}
	addNewRecord(BatchUpdateTypeUserQuota, user.Id, -90)
	shutdown, stop := context.WithTimeout(t.Context(), 5*time.Second)
	defer stop()
	require.NoError(t, drainBatch(shutdown))
	assert.Equal(t, 740, getUserQuotaFromDB(t, user.Id))
}

type batchCommitPool struct {
	gorm.ConnPool
	nextCommit func(*sql.Tx) error
}

func (pool *batchCommitPool) BeginTx(ctx context.Context, opts *sql.TxOptions) (gorm.ConnPool, error) {
	tx, err := pool.ConnPool.(gorm.TxBeginner).BeginTx(ctx, opts)
	if err != nil {
		return nil, err
	}
	if pool.nextCommit == nil {
		return tx, nil
	}
	commit := pool.nextCommit
	pool.nextCommit = nil
	return &batchCommitTx{Tx: tx, commit: commit}, nil
}

type batchCommitTx struct {
	*sql.Tx
	commit func(*sql.Tx) error
}

func (tx *batchCommitTx) Commit() error {
	return tx.commit(tx.Tx)
}
