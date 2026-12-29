package controller

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	"github.com/thanhpk/randstr"
)

const (
	rivoDefaultPayerName    = "Cines User"
	rivoDefaultPayerEmail   = "pay@cines.ai"
	rivoDefaultPayerPhone   = "0900000000"
	rivoDefaultPayerCity    = "Ho Chi Minh"
	rivoDefaultPayerAddress = "District 1"
)

var newRivoClientForSandbox = service.NewRivoClientForSandbox

func getRivoCurrency() string {
	if c := strings.TrimSpace(setting.RivoCurrency); c != "" {
		return strings.ToUpper(c)
	}
	return "VND"
}

func rivoTopUpBounds() (minTopUp int64, maxTopUp int64) {
	minTopUp = max(int64(setting.RivoMinTopUp), int64(1))
	if !isFinitePositive(setting.RivoUnitPrice) {
		return minTopUp, 0
	}
	unitPrice := decimal.NewFromFloat(setting.RivoUnitPrice)
	minAmountVND := setting.GetRivoMinAmountVND()
	maxAmountVND := setting.GetRivoMaxAmountVND()
	minFromVND := decimal.NewFromInt(minAmountVND).Div(unitPrice).Ceil().IntPart()
	minTopUp = max(minTopUp, minFromVND, int64(1))
	maxTopUp = decimal.NewFromInt(maxAmountVND).Div(unitPrice).Floor().IntPart()
	return minTopUp, maxTopUp
}

func rivoTopUpBoundsForDisplay() (minTopUp int64, maxTopUp int64) {
	minUnits, maxUnits := rivoTopUpBounds()
	if operation_setting.GetQuotaDisplayType() != operation_setting.QuotaDisplayTypeTokens || !isFinitePositive(common.QuotaPerUnit) {
		return minUnits, maxUnits
	}
	quotaPerUnit := decimal.NewFromFloat(common.QuotaPerUnit)
	if minUnits > 0 {
		if quota, err := common.WalletQuotaFromDecimalStrict(decimal.NewFromInt(minUnits).Mul(quotaPerUnit)); err == nil {
			minTopUp = int64(quota)
		} else {
			minTopUp = int64(common.MaxWalletQuota)
		}
	}
	if maxUnits > 0 {
		if quota, err := common.WalletQuotaFromDecimalStrict(decimal.NewFromInt(maxUnits).Mul(quotaPerUnit)); err == nil {
			maxTopUp = int64(quota)
		} else {
			maxTopUp = int64(common.MaxWalletQuota)
		}
	}
	return minTopUp, maxTopUp
}

func calculateRivoAmountVND(amount int64, group string) (normalizedUnit int64, vndAmount int64, err error) {
	if amount <= 0 {
		return 0, 0, common.NewMessage("Invalid top-up amount")
	}
	if !isFinitePositive(setting.RivoUnitPrice) {
		return 0, 0, common.NewMessage("Rivo payment is not configured properly")
	}

	if operation_setting.GetQuotaDisplayType() == operation_setting.QuotaDisplayTypeTokens {
		if !isFinitePositive(common.QuotaPerUnit) {
			return 0, 0, common.NewMessage("Invalid top-up amount")
		}
		units := decimal.NewFromFloat(common.QuotaPerUnit)
		quotient, remainder := decimal.NewFromInt(amount).QuoRem(units, 0)
		if !remainder.IsZero() || !quotient.IsInteger() || quotient.LessThanOrEqual(decimal.Zero) {
			return 0, 0, fmt.Errorf("TOKENS 模式下充值数量必须是 %s 的整数倍", units.String())
		}
		normalizedUnit = quotient.IntPart()
	} else {
		normalizedUnit = amount
	}

	minTopUp, _ := rivoTopUpBounds()
	if normalizedUnit < minTopUp {
		displayMin, _ := rivoTopUpBoundsForDisplay()
		return 0, 0, common.NewMessage("Top-up amount cannot be less than {{min}}", map[string]any{"min": displayMin})
	}

	topupGroupRatio := common.GetTopupGroupRatio(group)
	if !isFinitePositive(topupGroupRatio) {
		topupGroupRatio = 1
	}
	discount := 1.0
	if ds, ok := operation_setting.GetPaymentSetting().AmountDiscount[int(amount)]; ok && isFinitePositive(ds) {
		discount = ds
	}

	vndDec := decimal.NewFromInt(normalizedUnit).
		Mul(decimal.NewFromFloat(setting.RivoUnitPrice)).
		Mul(decimal.NewFromFloat(topupGroupRatio)).
		Mul(decimal.NewFromFloat(discount)).
		Round(0)

	minAmountVND := setting.GetRivoMinAmountVND()
	maxAmountVND := setting.GetRivoMaxAmountVND()
	if vndDec.LessThan(decimal.NewFromInt(minAmountVND)) {
		return 0, 0, fmt.Errorf("单笔支付金额不能低于 %d VND (minimum %d VND)", minAmountVND, minAmountVND)
	}
	if vndDec.GreaterThan(decimal.NewFromInt(maxAmountVND)) {
		return 0, 0, fmt.Errorf("单笔支付金额不能超过 %d VND (maximum %d VND)", maxAmountVND, maxAmountVND)
	}

	return normalizedUnit, vndDec.IntPart(), nil
}

func rivoAmountMatchesOrder(order *model.TopUp, rawAmount string, rawPidAmount string) error {
	expected := decimal.NewFromFloat(order.Money).Round(0)
	amountStr := strings.TrimSpace(rawAmount)
	if amountStr == "" {
		return errors.New("missing rivo amount")
	}
	amountDec, err := decimal.NewFromString(amountStr)
	if err != nil {
		return fmt.Errorf("invalid rivo amount %q: %w", rawAmount, err)
	}
	if !amountDec.Equal(expected) {
		return fmt.Errorf("rivo amount mismatch: expected %s got %s", expected.String(), amountDec.String())
	}
	pidStr := strings.TrimSpace(rawPidAmount)
	if pidStr != "" {
		pidDec, err := decimal.NewFromString(pidStr)
		if err != nil {
			return fmt.Errorf("invalid rivo pidAmount %q: %w", rawPidAmount, err)
		}
		if !pidDec.Equal(expected) {
			return fmt.Errorf("rivo pidAmount mismatch: expected %s got %s", expected.String(), pidDec.String())
		}
	}
	return nil
}

func RequestRivoAmount(c *gin.Context) {
	if !isRivoTopUpEnabled() {
		paymentError(c, common.NewMessage("Rivo payment is not enabled"))
		return
	}

	var req AmountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		paymentError(c, common.NewMessage("Invalid parameters"))
		return
	}
	id := c.GetInt("id")
	if _, ok := checkedTopUpQuantity(c, id, req.Amount, 1); !ok {
		return
	}
	group, err := model.GetUserGroup(id, true)
	if err != nil {
		paymentError(c, common.NewMessage("Failed to get the user group"))
		return
	}
	_, vndAmount, err := calculateRivoAmountVND(req.Amount, group)
	if err != nil {
		paymentError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "success", "data": strconv.FormatInt(vndAmount, 10)})
}

func RequestRivoPay(c *gin.Context) {
	if !isRivoTopUpEnabled() {
		paymentError(c, common.NewMessage("Rivo payment is not enabled"))
		return
	}

	var req AmountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		paymentError(c, common.NewMessage("Invalid parameters"))
		return
	}
	id := c.GetInt("id")
	if _, ok := checkedTopUpQuantity(c, id, req.Amount, 1); !ok {
		return
	}

	user, err := model.GetUserById(id, false)
	if err != nil || user == nil {
		paymentError(c, common.NewMessage("User does not exist"))
		return
	}
	group, err := model.GetUserGroup(id, true)
	if err != nil {
		paymentError(c, common.NewMessage("Failed to get the user group"))
		return
	}

	normalizedUnit, vndAmount, err := calculateRivoAmountVND(req.Amount, group)
	if err != nil {
		paymentError(c, err)
		return
	}

	sandbox := setting.RivoSandbox
	client, err := newRivoClientForSandbox(sandbox)
	if err != nil {
		logger.LogError(c.Request.Context(), common.LogText("Rivo client initialization failed user_id=%d error=%q", id, err.Error()))
		paymentError(c, common.NewMessage("Payment configuration error"))
		return
	}

	tradeNo := fmt.Sprintf("RIVO-%d-%d-%s", id, time.Now().UnixMilli(), randstr.String(6))
	currency := getRivoCurrency()

	topUp := &model.TopUp{
		UserId:          id,
		Amount:          normalizedUnit,
		Money:           float64(vndAmount),
		TradeNo:         tradeNo,
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
		PaidAmount:      strconv.FormatInt(vndAmount, 10),
		PaidCurrency:    currency,
		PaidSandbox:     sandbox,
	}
	if err := topUp.Insert(); err != nil {
		logger.LogError(c.Request.Context(), common.LogText("Rivo failed to create top-up order user_id=%d trade_no=%s amount=%d error=%q", id, tradeNo, req.Amount, err.Error()))
		paymentError(c, common.NewMessage("Failed to create order"))
		return
	}

	notifyURL := strings.TrimSpace(setting.RivoNotifyUrl)
	if notifyURL == "" {
		notifyURL = service.GetCallbackAddress() + "/api/rivo/webhook"
	}
	returnURL := strings.TrimSpace(setting.RivoReturnUrl)
	if returnURL == "" {
		returnURL = paymentReturnPath("/wallet?show_history=true")
	}

	payerName := strings.TrimSpace(user.Username)
	if payerName == "" {
		payerName = rivoDefaultPayerName
	}
	payerEmail := strings.TrimSpace(user.Email)
	if payerEmail == "" {
		payerEmail = rivoDefaultPayerEmail
	}
	clientIP := strings.TrimSpace(c.ClientIP())
	if clientIP == "" {
		clientIP = "127.0.0.1"
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()
	resp, err := client.CreateOrder(ctx, &service.RivoCreateOrderRequest{
		TradeNo:   tradeNo,
		Amount:    vndAmount,
		Currency:  currency,
		ClientIP:  clientIP,
		Name:      payerName,
		Phone:     rivoDefaultPayerPhone,
		Email:     payerEmail,
		City:      rivoDefaultPayerCity,
		Address:   rivoDefaultPayerAddress,
		NotifyURL: notifyURL,
		ReturnURL: returnURL,
		Subject:   fmt.Sprintf("Top-up %d", normalizedUnit),
	})
	if err != nil {
		logger.LogError(c.Request.Context(), common.LogText("Rivo failed to create order user_id=%d trade_no=%s amount_vnd=%d error=%q", id, tradeNo, vndAmount, err.Error()))
		if markErr := model.UpdatePendingTopUpStatus(tradeNo, model.PaymentProviderRivo, common.TopUpStatusFailed); markErr != nil && !errors.Is(markErr, model.ErrTopUpStatusInvalid) {
			logger.LogError(c.Request.Context(), common.LogText("Rivo failed to mark order failed trade_no=%s error=%q", tradeNo, markErr.Error()))
		}
		paymentError(c, common.NewMessage("Failed to start payment"))
		return
	}

	logger.LogInfo(c.Request.Context(), common.LogText("Rivo top-up order created user_id=%d trade_no=%s out_trade_no=%s amount_vnd=%d sandbox=%t", id, tradeNo, resp.OutTradeNo, vndAmount, sandbox))

	c.JSON(http.StatusOK, gin.H{
		"message": "success",
		"data": gin.H{
			"trade_no":        tradeNo,
			"out_trade_no":    resp.OutTradeNo,
			"qr_code":         resp.QRCode,
			"cashier_url":     resp.CashierURL,
			"bank_account_no": resp.BankAccountNo,
			"bank_name":       resp.BankName,
			"account_name":    resp.AccountName,
			"amount":          strconv.FormatInt(vndAmount, 10),
			"currency":        currency,
			"sandbox":         sandbox,
		},
	})
}

func RivoWebhook(c *gin.Context) {
	if !isRivoWebhookEnabled() {
		logger.LogWarn(c.Request.Context(), common.LogText("Rivo webhook rejected reason=webhook_disabled path=%q client_ip=%s", c.Request.RequestURI, c.ClientIP()))
		c.AbortWithStatus(http.StatusForbidden)
		return
	}

	bodyBytes, err := io.ReadAll(c.Request.Body)
	if err != nil {
		logger.LogError(c.Request.Context(), common.LogText("Rivo webhook failed to read body path=%q client_ip=%s error=%q", c.Request.RequestURI, c.ClientIP(), err.Error()))
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}

	event, err := service.ParseAndVerifyRivoWebhook(bodyBytes, strings.TrimSpace(setting.RivoSecretKey))
	if err != nil {
		logger.LogWarn(c.Request.Context(), common.LogText("Rivo webhook signature verification failed path=%q client_ip=%s error=%q", c.Request.RequestURI, c.ClientIP(), err.Error()))
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}

	if event.MchID != strings.TrimSpace(setting.RivoMerchantId) {
		logger.LogWarn(c.Request.Context(), common.LogText("Rivo webhook mchId mismatch trade_no=%s got=%q client_ip=%s", event.TradeNo, event.MchID, c.ClientIP()))
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	if !strings.EqualFold(strings.TrimSpace(event.Currency), "VND") {
		logger.LogWarn(c.Request.Context(), common.LogText("Rivo webhook currency mismatch trade_no=%s currency=%q client_ip=%s", event.TradeNo, event.Currency, c.ClientIP()))
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}

	switch event.PayStatus {
	case service.RivoPayStatusSuccess:
		order := model.GetTopUpByTradeNo(event.TradeNo)
		if order == nil || order.PaymentProvider != model.PaymentProviderRivo {
			logger.LogWarn(c.Request.Context(), common.LogText("Rivo webhook order not found or provider mismatch trade_no=%s client_ip=%s", event.TradeNo, c.ClientIP()))
			c.AbortWithStatus(http.StatusBadRequest)
			return
		}
		if err := rivoAmountMatchesOrder(order, event.Amount, event.PidAmount); err != nil {
			logger.LogError(c.Request.Context(), common.LogText("Rivo webhook amount verification failed trade_no=%s amount=%q pidAmount=%q order_money=%.0f client_ip=%s error=%q", event.TradeNo, event.Amount, event.PidAmount, order.Money, c.ClientIP(), err.Error()))
			c.AbortWithStatus(http.StatusBadRequest)
			return
		}

		LockOrder(event.TradeNo)
		defer UnlockOrder(event.TradeNo)

		paidVND := decimal.NewFromFloat(order.Money).Round(0).String()
		alreadyDone, err := model.RechargeRivo(event.TradeNo, c.ClientIP(), model.PartnerPayment{
			Amount:   paidVND,
			Currency: "VND",
			Sandbox:  order.PaidSandbox,
		})
		if err != nil {
			logger.LogError(c.Request.Context(), common.LogText("Rivo webhook settlement failed trade_no=%s client_ip=%s error=%q", event.TradeNo, c.ClientIP(), err.Error()))
			c.AbortWithStatus(http.StatusInternalServerError)
			return
		}
		if alreadyDone {
			logger.LogInfo(c.Request.Context(), common.LogText("Rivo duplicate webhook ignored trade_no=%s client_ip=%s", event.TradeNo, c.ClientIP()))
		} else {
			logger.LogInfo(c.Request.Context(), common.LogText("Rivo webhook top-up succeeded trade_no=%s out_trade_no=%s client_ip=%s", event.TradeNo, event.OutTradeNo, c.ClientIP()))
		}
		c.String(http.StatusOK, "ok")

	case service.RivoPayStatusFailed:
		LockOrder(event.TradeNo)
		defer UnlockOrder(event.TradeNo)

		if err := model.UpdatePendingTopUpStatus(event.TradeNo, model.PaymentProviderRivo, common.TopUpStatusFailed); err != nil &&
			!errors.Is(err, model.ErrTopUpNotFound) &&
			!errors.Is(err, model.ErrTopUpStatusInvalid) {
			logger.LogError(c.Request.Context(), common.LogText("Rivo webhook failed to mark order failed trade_no=%s error=%q", event.TradeNo, err.Error()))
			c.AbortWithStatus(http.StatusInternalServerError)
			return
		}
		c.String(http.StatusOK, "ok")

	default:
		logger.LogInfo(c.Request.Context(), common.LogText("Rivo webhook ignored payStatus=%d trade_no=%s client_ip=%s", event.PayStatus, event.TradeNo, c.ClientIP()))
		c.String(http.StatusOK, "ok")
	}
}

func reconcileRivoOrder(ctx context.Context, client *service.RivoClient, order *model.TopUp, callerIP string, expireIfPending bool) error {
	if order == nil || order.PaymentProvider != model.PaymentProviderRivo {
		return model.ErrPaymentMethodMismatch
	}
	if order.Status != common.TopUpStatusPending && order.Status != common.TopUpStatusExpired {
		return nil
	}

	resp, err := client.QueryOrder(ctx, order.TradeNo)
	if err != nil {
		return err
	}

	switch resp.PayStatus {
	case service.RivoPayStatusSuccess:
		expectedCurrency := strings.ToUpper(strings.TrimSpace(order.PaidCurrency))
		if expectedCurrency == "" {
			expectedCurrency = "VND"
		}
		respCurrency := strings.TrimSpace(resp.Currency)
		if respCurrency != "" && !strings.EqualFold(respCurrency, expectedCurrency) {
			return fmt.Errorf("rivo query currency mismatch: expected %q got %q", expectedCurrency, resp.Currency)
		}
		if err := rivoAmountMatchesOrder(order, resp.Amount, resp.PidAmount); err != nil {
			return err
		}
		LockOrder(order.TradeNo)
		defer UnlockOrder(order.TradeNo)

		paidVND := decimal.NewFromFloat(order.Money).Round(0).String()
		_, err := model.RechargeRivo(order.TradeNo, callerIP, model.PartnerPayment{
			Amount:   paidVND,
			Currency: expectedCurrency,
			Sandbox:  order.PaidSandbox,
		})
		return err

	case service.RivoPayStatusFailed:
		LockOrder(order.TradeNo)
		defer UnlockOrder(order.TradeNo)

		err := model.UpdatePendingTopUpStatus(order.TradeNo, model.PaymentProviderRivo, common.TopUpStatusFailed)
		if errors.Is(err, model.ErrTopUpStatusInvalid) {
			return nil
		}
		return err

	case service.RivoPayStatusPending:
		if !expireIfPending || order.Status != common.TopUpStatusPending {
			return nil
		}
		LockOrder(order.TradeNo)
		defer UnlockOrder(order.TradeNo)

		err := model.UpdatePendingTopUpStatus(order.TradeNo, model.PaymentProviderRivo, common.TopUpStatusExpired)
		if errors.Is(err, model.ErrTopUpStatusInvalid) {
			return nil
		}
		return err

	default:
		return fmt.Errorf("unknown rivo payStatus %d", resp.PayStatus)
	}
}

func GetRivoOrder(c *gin.Context) {
	tradeNo := strings.TrimSpace(c.Param("trade_no"))
	userID := c.GetInt("id")
	order := model.GetTopUpByTradeNo(tradeNo)
	if order == nil || order.UserId != userID || order.PaymentProvider != model.PaymentProviderRivo {
		c.JSON(http.StatusNotFound, gin.H{"message": "error", "data": "Order does not exist"})
		return
	}

	if order.Status == common.TopUpStatusPending {
		client, err := newRivoClientForSandbox(order.PaidSandbox)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
		defer cancel()
		if err := reconcileRivoOrder(ctx, client, order, c.ClientIP(), false); err != nil {
			logger.LogError(ctx, common.LogText("Rivo order query failed trade_no=%s error=%q", tradeNo, err.Error()))
			c.JSON(http.StatusBadGateway, gin.H{"message": "error", "data": "Failed to query Rivo order"})
			return
		}
		order = model.GetTopUpByTradeNo(tradeNo)
		if order == nil {
			c.JSON(http.StatusNotFound, gin.H{"message": "error", "data": "Order does not exist"})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "success",
		"data": gin.H{
			"trade_no": tradeNo,
			"status":   order.Status,
		},
	})
}
