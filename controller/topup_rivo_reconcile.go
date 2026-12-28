package controller

import (
	"context"
	"fmt"
	"time"

	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
)

const (
	rivoOrderTimeout        = 30 * time.Minute
	rivoLateReconcileWindow = 24 * time.Hour
)

type rivoReconcileHandler struct{}

func (rivoReconcileHandler) Type() string            { return "rivo_reconcile" }
func (rivoReconcileHandler) Interval() time.Duration { return time.Minute }
func (rivoReconcileHandler) NewPayload() any         { return nil }
func (rivoReconcileHandler) Enabled() bool {
	if !isRivoWebhookConfigured() {
		return false
	}
	now := time.Now()
	orders, err := model.PendingRivoTopUps(0, now.Add(-rivoOrderTimeout).Unix())
	if err == nil && len(orders) > 0 {
		return true
	}
	expiredOrders, err := model.RecentExpiredRivoTopUps(0, now.Add(-rivoLateReconcileWindow).Unix())
	return err == nil && len(expiredOrders) > 0
}

func (rivoReconcileHandler) Run(ctx context.Context, task *model.SystemTask, runnerID string) {
	now := time.Now()
	cutoff := now.Add(-rivoOrderTimeout).Unix()
	expiredCutoff := now.Add(-rivoLateReconcileWindow).Unix()
	var checked, unresolved int
	var runErr error

	clients := make(map[bool]*service.RivoClient, 2)
	clientFor := func(sandbox bool) (*service.RivoClient, error) {
		if client, ok := clients[sandbox]; ok {
			return client, nil
		}
		client, err := newRivoClientForSandbox(sandbox)
		if err != nil {
			return nil, err
		}
		clients[sandbox] = client
		return client, nil
	}

	reconcileOrder := func(order *model.TopUp, expireIfPending bool) {
		client, err := clientFor(order.PaidSandbox)
		if err != nil {
			unresolved++
			if runErr == nil {
				runErr = fmt.Errorf("rivo reconciliation configuration invalid: %w", err)
			}
			return
		}
		orderCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
		err = reconcileRivoOrder(orderCtx, client, order, "", expireIfPending)
		cancel()
		checked++
		if err != nil {
			unresolved++
			logger.LogWarn(ctx, fmt.Sprintf("rivo reconciliation status=%s trade_no=%s error=%s", order.Status, order.TradeNo, err))
		}
	}

	var cursor int
	for ctx.Err() == nil {
		orders, err := model.PendingRivoTopUps(cursor, cutoff)
		if err != nil {
			runErr = err
			break
		}
		if len(orders) == 0 {
			break
		}
		for i := range orders {
			if ctx.Err() != nil {
				break
			}
			order := &orders[i]
			cursor = order.Id
			reconcileOrder(order, true)
		}
	}

	var expiredCursor int
	for ctx.Err() == nil && runErr == nil {
		orders, err := model.RecentExpiredRivoTopUps(expiredCursor, expiredCutoff)
		if err != nil {
			runErr = err
			break
		}
		if len(orders) == 0 {
			break
		}
		for i := range orders {
			if ctx.Err() != nil {
				break
			}
			order := &orders[i]
			expiredCursor = order.Id
			reconcileOrder(order, false)
		}
	}

	if ctx.Err() != nil {
		runErr = ctx.Err()
	}
	status := model.SystemTaskStatusSucceeded
	if runErr != nil || unresolved > 0 {
		status = model.SystemTaskStatusFailed
	}
	finishSystemTaskHandler(task, runnerID, status, map[string]int{"checked": checked, "unresolved": unresolved}, runErr)
}
