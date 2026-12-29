package controller

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAlipayNativeQuoteRejectsPartialTokenUnitAndKeepsGroupDiscount(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	oldTopupGroupRatio := common.TopupGroupRatio2JSONString()
	common.QuotaPerUnit = 500000
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
	require.NoError(t, common.UpdateTopupGroupRatioByJSONString(`{"vip":1.2}`))
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
		require.NoError(t, common.UpdateTopupGroupRatioByJSONString(oldTopupGroupRatio))
	})
	config := model.AlipayNativeConfig{UnitPrice: 10, MinTopUp: 2}

	_, _, err := alipayNativeQuote(config, 500001, "vip")
	require.Error(t, err)
	_, _, err = alipayNativeQuote(config, 500000, "vip")
	require.Error(t, err)
	stored, money, err := alipayNativeQuote(config, 1_000_000, "vip")
	require.NoError(t, err)
	assert.Equal(t, int64(2), stored)
	assert.Equal(t, "24.00", money.StringFixed(2))
}
