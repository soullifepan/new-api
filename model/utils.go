package model

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"

	"github.com/bytedance/gopkg/util/gopool"
	"gorm.io/gorm"
)

const (
	BatchUpdateTypeUserQuota = iota
	BatchUpdateTypeTokenQuota
	BatchUpdateTypeUsedQuota
	BatchUpdateTypeChannelUsedQuota
	BatchUpdateTypeRequestCount
	BatchUpdateTypeCount // if you add a new type, you need to add a new map and a new lock
)

var batchUpdateStores []map[int]int
var batchUpdateLocks []sync.Mutex
var batchUpdateRunMu sync.Mutex
var batchUpdaterMu sync.Mutex
var batchUpdaterStop chan struct{}
var batchUpdaterDone chan struct{}
var walletMarkerHeartbeatStop chan struct{}
var walletMarkerHeartbeatDone chan struct{}

func init() {
	for range BatchUpdateTypeCount {
		batchUpdateStores = append(batchUpdateStores, make(map[int]int))
		batchUpdateLocks = append(batchUpdateLocks, sync.Mutex{})
	}
}

func InitBatchUpdater() {
	batchUpdaterMu.Lock()
	if batchUpdaterStop != nil {
		batchUpdaterMu.Unlock()
		return
	}
	stopCh := make(chan struct{})
	doneCh := make(chan struct{})
	hbStopCh := make(chan struct{})
	hbDoneCh := make(chan struct{})
	batchUpdaterStop = stopCh
	batchUpdaterDone = doneCh
	walletMarkerHeartbeatStop = hbStopCh
	walletMarkerHeartbeatDone = hbDoneCh
	batchUpdaterMu.Unlock()

	interval := time.Duration(max(common.BatchUpdateInterval, 1)) * time.Second
	gopool.Go(func() {
		defer close(doneCh)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-stopCh:
				return
			case <-ticker.C:
				batchUpdate()
			}
		}
	})

	hbInterval := walletBatchMarkerHeartbeatInterval()
	gopool.Go(func() {
		defer close(hbDoneCh)
		ticker := time.NewTicker(hbInterval)
		defer ticker.Stop()
		for {
			select {
			case <-hbStopCh:
				return
			case <-ticker.C:
				renewWalletBatchMarkers(walletBatchNow().Unix())
			}
		}
	})
}

func ShutdownBatchUpdater(ctx context.Context) error {
	batchUpdaterMu.Lock()
	stopCh := batchUpdaterStop
	doneCh := batchUpdaterDone
	hbStopCh := walletMarkerHeartbeatStop
	hbDoneCh := walletMarkerHeartbeatDone
	batchUpdaterStop = nil
	batchUpdaterDone = nil
	walletMarkerHeartbeatStop = nil
	walletMarkerHeartbeatDone = nil
	batchUpdaterMu.Unlock()

	// Keep the marker lease heartbeat alive throughout the final flush so
	// peers never reclaim this instance's markers while shutdown is draining.
	defer func() {
		if hbStopCh != nil {
			close(hbStopCh)
		}
		if hbDoneCh != nil {
			select {
			case <-hbDoneCh:
			case <-ctx.Done():
			}
		}
	}()

	if stopCh != nil {
		close(stopCh)
	}
	if doneCh != nil {
		select {
		case <-doneCh:
		case <-ctx.Done():
			return ctx.Err()
		}
	}

	backoff := 50 * time.Millisecond
	const maxBackoff = 500 * time.Millisecond
	for {
		batchUpdate()
		cleanupIdleInstanceWalletBatchMarkers()

		total, retryable := countPendingWalletBatchUsers()
		if total == 0 {
			return nil
		}
		if retryable == 0 {
			return fmt.Errorf("wallet batch updater shutdown incomplete: %d user(s) still have unflushed deltas", total)
		}

		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			remaining, _ := countPendingWalletBatchUsers()
			return fmt.Errorf("wallet batch updater shutdown timed out with %d user(s) remaining: %w", remaining, ctx.Err())
		case <-timer.C:
		}
		backoff = min(backoff*2, maxBackoff)
	}
}

func addNewRecord(type_ int, id int, value int) {
	batchUpdateLocks[type_].Lock()
	defer batchUpdateLocks[type_].Unlock()
	old, ok := batchUpdateStores[type_][id]
	if !ok {
		batchUpdateStores[type_][id] = value
		return
	}

	sum := old + value
	if (value > 0 && sum < old) || (value < 0 && sum > old) {
		common.SysError(common.LogText("batch update overflow: type=%d id=%d old=%d value=%d", type_, id, old, value))
		if value > 0 {
			sum = math.MaxInt
		} else {
			sum = math.MinInt
		}
	}
	batchUpdateStores[type_][id] = sum
}

func pendingBatchUpdateDelta(type_ int, id int) int {
	if !common.BatchUpdateEnabled {
		return 0
	}
	batchUpdateLocks[type_].Lock()
	delta := batchUpdateStores[type_][id]
	batchUpdateLocks[type_].Unlock()
	return delta
}

func batchUpdate() {
	batchUpdateRunMu.Lock()
	defer batchUpdateRunMu.Unlock()

	// check if there's any data to update
	hasData := false
	for i := range BatchUpdateTypeCount {
		batchUpdateLocks[i].Lock()
		if len(batchUpdateStores[i]) > 0 {
			hasData = true
			batchUpdateLocks[i].Unlock()
			break
		}
		batchUpdateLocks[i].Unlock()
	}

	if !hasData {
		return
	}

	common.SysLog(common.LogText("batch update started"))
	stores := make([]map[int]int, BatchUpdateTypeCount)
	for i := range BatchUpdateTypeCount {
		if i == BatchUpdateTypeUserQuota {
			continue // wallet deltas stay queued until their DB transaction commits
		}
		batchUpdateLocks[i].Lock()
		stores[i] = batchUpdateStores[i]
		batchUpdateStores[i] = make(map[int]int)
		batchUpdateLocks[i].Unlock()
	}

	for i, store := range stores {
		if i == BatchUpdateTypeUserQuota || i == BatchUpdateTypeUsedQuota || i == BatchUpdateTypeRequestCount {
			continue
		}
		for key, value := range store {
			switch i {
			case BatchUpdateTypeTokenQuota:
				err := increaseTokenQuota(key, value)
				if err != nil {
					common.SysLog(common.LogText("failed to batch update token quota: %s", err.Error()))
				}
			case BatchUpdateTypeChannelUsedQuota:
				updateChannelUsedQuota(key, value)
			}
		}
	}

	flushWalletBatch()
	usedQuotaStore := stores[BatchUpdateTypeUsedQuota]
	requestCountStore := stores[BatchUpdateTypeRequestCount]

	userIDs := make(map[int]struct{}, len(usedQuotaStore)+len(requestCountStore))
	for key := range usedQuotaStore {
		userIDs[key] = struct{}{}
	}
	for key := range requestCountStore {
		userIDs[key] = struct{}{}
	}
	for key := range userIDs {
		updateUserQuotaUsedQuotaAndRequestCount(key, 0, usedQuotaStore[key], requestCountStore[key])
	}
	common.SysLog(common.LogText("batch update finished"))
}

func RecordExist(err error) (bool, error) {
	if err == nil {
		return true, nil
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return false, nil
	}
	return false, err
}

func shouldUpdateRedis(fromDB bool, err error) bool {
	return common.RedisEnabled && fromDB && err == nil
}
