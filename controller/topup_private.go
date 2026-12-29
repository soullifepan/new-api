package controller

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
)

func appendPrivateTopUpInfo(data gin.H, complianceConfirmed bool) {
	alipayNativeConfig, _ := model.GetAlipayNativeConfig()
	enableRivo := isRivoTopUpEnabled()
	rivoMinTopUp, rivoMaxTopUp := rivoTopUpBoundsForDisplay()

	data["enable_alipay_native"] = complianceConfirmed && isAlipayNativeConfigEnabled(alipayNativeConfig)
	data["enable_rivo_topup"] = enableRivo
	data["alipay_native_min_topup"] = alipayNativeMinTopUpForDisplay(alipayNativeConfig.MinTopUp)
	data["alipay_native_sandbox"] = alipayNativeConfig.Sandbox
	data["rivo_min_topup"] = rivoMinTopUp
	data["rivo_max_topup"] = rivoMaxTopUp
	data["rivo_unit_price"] = setting.RivoUnitPrice
	data["rivo_currency"] = getRivoCurrency()
	data["rivo_sandbox"] = setting.RivoSandbox
	data["rivo_min_vnd"] = setting.GetRivoMinAmountVND()
	data["rivo_max_vnd"] = setting.GetRivoMaxAmountVND()
}

func alipayNativeMinTopUpForDisplay(minTopUp int) int64 {
	if minTopUp <= 0 {
		return 0
	}
	if operation_setting.GetQuotaDisplayType() != operation_setting.QuotaDisplayTypeTokens || !isFinitePositive(common.QuotaPerUnit) {
		return int64(minTopUp)
	}
	value := decimal.NewFromInt(int64(minTopUp)).Mul(decimal.NewFromFloat(common.QuotaPerUnit))
	quota, err := common.WalletQuotaFromDecimalStrict(value)
	if err != nil {
		return int64(common.MaxWalletQuota)
	}
	return int64(quota)
}
