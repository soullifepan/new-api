package model

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

// WalletBatchMarker blocks transfers while a process buffers wallet changes.
// Live processes renew their markers on every flush; expired markers from
// crashed processes are reclaimed after the lease TTL so accounts do not stay
// wedged indefinitely.
type WalletBatchMarker struct {
	UserID     int    `gorm:"primaryKey"`
	InstanceID string `gorm:"primaryKey;type:varchar(64)"`
	UpdatedAt  int64  `gorm:"type:bigint;not null;default:0;index"`
}

var walletBatchInstanceID = common.GetRandomString(32)
var walletBatchUserLocks [256]sync.Mutex

// A transaction error can mean COMMIT succeeded but its acknowledgement was
// lost. Never enqueue another delta for that user until an operator reconciles
// the local queue with the database. The process must keep running for other
// users, so this is tracked per account.
var walletBatchUncertain sync.Map

func walletBatchUserLock(id int) *sync.Mutex {
	return &walletBatchUserLocks[uint(id)%uint(len(walletBatchUserLocks))]
}

func queueWalletQuotaDelta(id, delta int) error {
	lock := walletBatchUserLock(id)
	lock.Lock()
	defer lock.Unlock()
	if err := ensureWalletBatchMarker(id); err != nil {
		return err
	}
	addNewRecord(BatchUpdateTypeUserQuota, id, delta)
	if common.RedisEnabled {
		if _, err := cacheApplyUserQuotaDelta(id, int64(delta)); err != nil {
			common.SysLog("failed to update wallet quota cache: " + err.Error())
		}
	}
	return nil
}

// walletBatchMarkerLeaseTTL is the fixed cluster-wide lease duration for wallet
// batch markers. All nodes use the same constant rather than deriving TTL from
// local BatchUpdateInterval so readers never reclaim a live writer's marker
// early. Lease expiry relies on node clocks being synchronized (e.g. via NTP).
const walletBatchMarkerLeaseTTL = 180 * time.Second

// walletBatchMarkerLeaseTTLOverride and walletBatchNow are test hooks for
// shortening the lease/heartbeat duration and advancing time deterministically.
var walletBatchMarkerLeaseTTLOverride time.Duration
var walletBatchNow = time.Now

func getWalletBatchMarkerLeaseTTL() time.Duration {
	if walletBatchMarkerLeaseTTLOverride > 0 {
		return walletBatchMarkerLeaseTTLOverride
	}
	return walletBatchMarkerLeaseTTL
}

func walletBatchMarkerLeaseTTLSeconds() int64 {
	return max(int64(getWalletBatchMarkerLeaseTTL()/time.Second), 1)
}

func walletBatchMarkerHeartbeatInterval() time.Duration {
	return max(getWalletBatchMarkerLeaseTTL()/3, 10*time.Millisecond)
}

func stampLegacyWalletBatchMarkers(userIDs []int, now int64) error {
	if DB == nil || len(userIDs) == 0 {
		return nil
	}
	return DB.Model(&WalletBatchMarker{}).
		Where("user_id IN ? AND instance_id <> ? AND updated_at = 0", userIDs, walletBatchInstanceID).
		UpdateColumn("updated_at", now).Error
}

func reclaimStaleWalletBatchMarkersTx(tx *gorm.DB, userIDs []int, now int64) error {
	if len(userIDs) == 0 {
		return nil
	}
	if err := tx.Model(&WalletBatchMarker{}).
		Where("user_id IN ? AND instance_id <> ? AND updated_at = 0", userIDs, walletBatchInstanceID).
		UpdateColumn("updated_at", now).Error; err != nil {
		return err
	}
	cutoff := now - walletBatchMarkerLeaseTTLSeconds()
	var stale []WalletBatchMarker
	if err := tx.Where("user_id IN ? AND instance_id <> ? AND updated_at > 0 AND updated_at < ?", userIDs, walletBatchInstanceID, cutoff).
		Find(&stale).Error; err != nil {
		return err
	}
	for _, marker := range stale {
		result := tx.Where("user_id = ? AND instance_id = ? AND updated_at > 0 AND updated_at < ?",
			marker.UserID, marker.InstanceID, cutoff).
			Delete(&WalletBatchMarker{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected > 0 {
			common.SysError(common.LogText("reclaimed stale wallet batch marker: user_id=%d instance_id=%s age=%ds",
				marker.UserID, marker.InstanceID, now-marker.UpdatedAt))
		}
	}
	return nil
}

func renewWalletBatchMarkers(now int64) {
	if DB == nil {
		return
	}
	if err := DB.Model(&WalletBatchMarker{}).
		Where("instance_id = ?", walletBatchInstanceID).
		UpdateColumn("updated_at", now).Error; err != nil {
		common.SysLog("failed to renew wallet batch markers: " + err.Error())
	}
}

func cleanupStaleWalletBatchMarkers(now int64) {
	if DB == nil {
		return
	}
	if err := DB.Model(&WalletBatchMarker{}).
		Where("instance_id <> ? AND updated_at = 0", walletBatchInstanceID).
		UpdateColumn("updated_at", now).Error; err != nil {
		common.SysLog("failed to stamp legacy wallet batch markers: " + err.Error())
	}
	cutoff := now - walletBatchMarkerLeaseTTLSeconds()
	var stale []WalletBatchMarker
	if err := DB.Where("instance_id <> ? AND updated_at > 0 AND updated_at < ?", walletBatchInstanceID, cutoff).
		Find(&stale).Error; err != nil {
		common.SysLog("failed to query stale wallet batch markers: " + err.Error())
		return
	}
	for _, marker := range stale {
		result := DB.Where("user_id = ? AND instance_id = ? AND updated_at > 0 AND updated_at < ?",
			marker.UserID, marker.InstanceID, cutoff).
			Delete(&WalletBatchMarker{})
		if result.Error != nil {
			common.SysLog("failed to cleanup stale wallet batch marker: " + result.Error.Error())
			continue
		}
		if result.RowsAffected > 0 {
			common.SysError(common.LogText("reclaimed stale wallet batch marker: user_id=%d instance_id=%s age=%ds",
				marker.UserID, marker.InstanceID, now-marker.UpdatedAt))
		}
	}
}

// cleanupIdleInstanceWalletBatchMarkers removes markers owned by this instance
// only for users with neither pending nor uncertain deltas, acquiring the same
// per-user lock used by enqueue and flush so in-flight deltas are never exposed.
func cleanupIdleInstanceWalletBatchMarkers() {
	if DB == nil {
		return
	}
	var ownMarkers []WalletBatchMarker
	if err := DB.Where("instance_id = ?", walletBatchInstanceID).Find(&ownMarkers).Error; err != nil {
		common.SysError(common.LogText("failed to list instance wallet batch markers: %v", err))
		return
	}
	for _, marker := range ownMarkers {
		lock := walletBatchUserLock(marker.UserID)
		lock.Lock()
		_, uncertain := walletBatchUncertain.Load(marker.UserID)
		batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
		_, hasPending := batchUpdateStores[BatchUpdateTypeUserQuota][marker.UserID]
		batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
		if !uncertain && !hasPending {
			if err := DB.Where("user_id = ? AND instance_id = ?", marker.UserID, walletBatchInstanceID).
				Delete(&WalletBatchMarker{}).Error; err != nil {
				common.SysError(common.LogText("failed to cleanup idle wallet batch marker: user_id=%d instance_id=%s error=%v",
					marker.UserID, walletBatchInstanceID, err))
			}
		}
		lock.Unlock()
	}
}

func countPendingWalletBatchUsers() (total int, retryable int) {
	batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
	defer batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
	for id := range batchUpdateStores[BatchUpdateTypeUserQuota] {
		total++
		if _, uncertain := walletBatchUncertain.Load(id); !uncertain {
			retryable++
		}
	}
	return total, retryable
}

func flushWalletBatch() {
	renewWalletBatchMarkers(walletBatchNow().Unix())

	batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
	ids := make([]int, 0, len(batchUpdateStores[BatchUpdateTypeUserQuota]))
	for id := range batchUpdateStores[BatchUpdateTypeUserQuota] {
		ids = append(ids, id)
	}
	batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()

	for _, id := range ids {
		lock := walletBatchUserLock(id)
		lock.Lock()
		if _, uncertain := walletBatchUncertain.Load(id); uncertain {
			lock.Unlock()
			continue
		}
		batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
		delta, exists := batchUpdateStores[BatchUpdateTypeUserQuota][id]
		batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
		if !exists {
			lock.Unlock()
			continue
		}
		var markerReclaimedEarly bool
		err := DB.Transaction(func(tx *gorm.DB) error {
			if delta != 0 {
				result := tx.Model(&User{}).Where("id = ?", id).UpdateColumn("quota", gorm.Expr("quota + ?", delta))
				if result.Error != nil {
					return result.Error
				}
				if result.RowsAffected != 1 {
					return gorm.ErrRecordNotFound
				}
			}
			result := tx.Where("user_id = ? AND instance_id = ?", id, walletBatchInstanceID).Delete(&WalletBatchMarker{})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected == 0 {
				markerReclaimedEarly = true
			}
			return nil
		})
		if err != nil {
			// COMMIT may have succeeded without an acknowledgement. Retrying
			// could apply the delta twice, so freeze this account for review.
			walletBatchUncertain.Store(id, struct{}{})
			common.SysError(fmt.Sprintf("wallet batch outcome is uncertain for user %d; manual reconciliation required: %v", id, err))
		} else {
			batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
			delete(batchUpdateStores[BatchUpdateTypeUserQuota], id)
			batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
			if markerReclaimedEarly {
				common.SysError(common.LogText("wallet batch marker missing during flush (reclaimed early): user_id=%d instance_id=%s delta=%d",
					id, walletBatchInstanceID, delta))
				if err := invalidateUserCache(id); err != nil {
					common.SysError(common.LogText("failed to invalidate user cache after early marker reclaim: user_id=%d error=%v", id, err))
				}
			}
		}
		lock.Unlock()
	}

	cleanupStaleWalletBatchMarkers(walletBatchNow().Unix())
}

// getWalletUserCache holds the user row while rebuilding an expired Redis
// balance, so a transfer cannot commit between the DB read and cache write.
func getWalletUserCache(userID int) (*UserBase, error) {
	lock := walletBatchUserLock(userID)
	lock.Lock()
	defer lock.Unlock()

	now := walletBatchNow().Unix()
	if err := stampLegacyWalletBatchMarkers([]int{userID}, now); err != nil {
		return nil, err
	}

	var user User
	err := DB.Transaction(func(tx *gorm.DB) error {
		if common.UsingMainDatabase(common.DatabaseTypeSQLite) {
			if err := tx.Model(&User{}).Where("id = ?", userID).
				UpdateColumn("quota", gorm.Expr("quota")).Error; err != nil {
				return err
			}
		}
		if err := lockForUpdate(tx).Omit("password", "access_token").First(&user, userID).Error; err != nil {
			return err
		}
		if err := reclaimStaleWalletBatchMarkersTx(tx, []int{userID}, now); err != nil {
			return err
		}
		var markers []WalletBatchMarker
		if err := lockForUpdate(tx).Where("user_id = ?", userID).Find(&markers).Error; err != nil {
			return err
		}
		if len(markers) != 0 {
			batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
			delta, queued := batchUpdateStores[BatchUpdateTypeUserQuota][userID]
			batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
			if len(markers) != 1 || markers[0].InstanceID != walletBatchInstanceID || !queued ||
				user.Quota < 0 || user.Quota > common.MaxWalletQuota ||
				delta < -common.MaxWalletQuota || delta > common.MaxWalletQuota {
				return ErrWalletQuotaPending
			}
			user.Quota += delta
			if user.Quota < 0 || user.Quota > common.MaxWalletQuota {
				return ErrWalletQuotaPending
			}
		}
		floor, floorErr := getUserAuthVersionFloor(userID)
		if floorErr == nil && floor > user.AuthVersion {
			return ErrUserAuthCachePending
		}
		if err := populateUserCache(user); err != nil {
			if errors.Is(err, ErrUserAuthCachePending) {
				return err
			}
			common.SysLog("failed to synchronously populate user cache: " + err.Error())
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return user.ToBaseUser(), nil
}

// The caller holds the user's striped lock until its cache mutation and batch
// enqueue complete. The database marker is the cross-instance transfer fence.
func ensureWalletBatchMarker(id int) error {
	if _, uncertain := walletBatchUncertain.Load(id); uncertain {
		return ErrWalletTransferUnavailable
	}
	batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
	_, exists := batchUpdateStores[BatchUpdateTypeUserQuota][id]
	batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
	if exists {
		return nil
	}
	err := DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).Select("id").First(&user, id).Error; err != nil {
			return err
		}
		if common.UsingMainDatabase(common.DatabaseTypeSQLite) {
			if err := tx.Model(&User{}).Where("id = ?", id).UpdateColumn("quota", gorm.Expr("quota")).Error; err != nil {
				return err
			}
		}
		var existing []WalletBatchMarker
		if err := tx.Where("user_id = ? AND instance_id = ?", id, walletBatchInstanceID).
			Limit(1).Find(&existing).Error; err != nil {
			return err
		}
		if len(existing) != 0 {
			// An old marker can only be left by an incomplete batch. Never reuse it.
			return ErrWalletTransferUnavailable
		}
		return tx.Create(&WalletBatchMarker{
			UserID:     id,
			InstanceID: walletBatchInstanceID,
			UpdatedAt:  walletBatchNow().Unix(),
		}).Error
	})
	if err != nil {
		return err
	}
	batchUpdateLocks[BatchUpdateTypeUserQuota].Lock()
	batchUpdateStores[BatchUpdateTypeUserQuota][id] = 0
	batchUpdateLocks[BatchUpdateTypeUserQuota].Unlock()
	return nil
}
