package model

import (
	"errors"
	"fmt"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

const (
	PaymentMethodRivo   = "rivo"
	PaymentProviderRivo = "rivo"
)

func beforeInsertPrivateTopUp(topUp *TopUp) {
	if topUp.PaymentProvider == PaymentProviderEpay {
		topUp.PaidAmount = decimal.NewFromFloat(topUp.Money).StringFixed(2)
		topUp.PaidCurrency = "CNY"
	}
}

// onTopupCompleted is the single transactional, idempotent private completion
// hook called by every top-up settlement path right after saving the order.
func onTopupCompleted(tx *gorm.DB, topUp *TopUp, payment ...PartnerPayment) error {
	if len(payment) > 0 {
		if err := topUp.ApplyPartnerPayment(payment[0]); err != nil {
			return err
		}
		if err := tx.Model(topUp).Updates(map[string]any{
			"paid_sandbox":  topUp.PaidSandbox,
			"paid_amount":   topUp.PaidAmount,
			"paid_currency": topUp.PaidCurrency,
		}).Error; err != nil {
			return err
		}
	}
	return recordPartnerCommission(tx, topUp)
}

// PendingRivoTopUps scans pending Rivo orders created at or before createdBefore
// using a keyset cursor so unresolved old orders cannot starve newer ones.
func PendingRivoTopUps(afterID int, createdBefore int64) ([]TopUp, error) {
	var orders []TopUp
	err := DB.Where("payment_provider = ? AND status = ? AND id > ? AND create_time <= ?", PaymentProviderRivo, common.TopUpStatusPending, afterID, createdBefore).
		Order("id ASC").Limit(100).Find(&orders).Error
	return orders, err
}

// RecentExpiredRivoTopUps scans recently expired Rivo orders created at or after
// createdAfter using a keyset cursor so late payments after timeout are still reconciled.
func RecentExpiredRivoTopUps(afterID int, createdAfter int64) ([]TopUp, error) {
	var orders []TopUp
	err := DB.Where("payment_provider = ? AND status = ? AND id > ? AND create_time >= ?", PaymentProviderRivo, common.TopUpStatusExpired, afterID, createdAfter).
		Order("id ASC").Limit(100).Find(&orders).Error
	return orders, err
}

// RechargeRivo atomically settles a Rivo order using a row lock.
// Pending, expired, and failed orders can transition to success on a verified
// paid notification or query; success remains an irreversible terminal state.
// alreadyDone is true when the order was already settled by an earlier call.
func RechargeRivo(tradeNo string, callerIp string, payment ...PartnerPayment) (alreadyDone bool, err error) {
	if tradeNo == "" {
		return false, errors.New("payment order number not provided")
	}

	refCol := "`trade_no`"
	if common.UsingMainDatabase(common.DatabaseTypePostgreSQL) {
		refCol = `"trade_no"`
	}

	var quotaToAdd int
	topUp := &TopUp{}
	err = DB.Transaction(func(tx *gorm.DB) error {
		if err := lockForUpdate(tx).Where(refCol+" = ?", tradeNo).First(topUp).Error; err != nil {
			return ErrTopUpNotFound
		}
		if topUp.PaymentProvider != PaymentProviderRivo {
			return ErrPaymentMethodMismatch
		}
		if topUp.Status == common.TopUpStatusSuccess {
			alreadyDone = true
			return nil
		}
		if topUp.Status != common.TopUpStatusPending &&
			topUp.Status != common.TopUpStatusExpired &&
			topUp.Status != common.TopUpStatusFailed {
			return ErrTopUpStatusInvalid
		}
		var quotaErr error
		quotaToAdd, quotaErr = common.WalletQuotaFromDecimalStrict(
			decimal.NewFromInt(topUp.Amount).Mul(decimal.NewFromFloat(common.QuotaPerUnit)),
		)
		if quotaErr != nil || quotaToAdd <= 0 {
			return ErrInvalidTopUpQuota
		}
		topUp.CompleteTime = common.GetTimestamp()
		topUp.Status = common.TopUpStatusSuccess
		if err := tx.Save(topUp).Error; err != nil {
			return err
		}
		if err := onTopupCompleted(tx, topUp, payment...); err != nil {
			return err
		}
		return creditTopUpQuota(tx, topUp.UserId, quotaToAdd, nil)
	})
	if err != nil {
		if !errors.Is(err, ErrTopUpNotFound) && !errors.Is(err, ErrPaymentMethodMismatch) && !errors.Is(err, ErrTopUpStatusInvalid) {
			common.SysError(common.LogText("rivo topup failed: %s", err.Error()))
		}
		return false, err
	}
	if alreadyDone {
		return true, nil
	}
	syncCreditUserQuotaCache(topUp.UserId, quotaToAdd, common.LogText("rivo topup"))

	common.SysLog(common.LogText("Rivo top-up succeeded trade_no=%s user_id=%d quota_to_add=%d money=%.0f", topUp.TradeNo, topUp.UserId, quotaToAdd, topUp.Money))
	RecordTopupLog(topUp.UserId, common.NewMessage("{{provider}} top-up succeeded, amount added: {{quota}}, payment amount: {{amount}}", map[string]any{"provider": "Rivo", "quota": logger.FormatQuota(quotaToAdd), "amount": fmt.Sprintf("%.0f VND", topUp.Money)}), callerIp, topUp.PaymentMethod, PaymentProviderRivo)
	return false, nil
}
