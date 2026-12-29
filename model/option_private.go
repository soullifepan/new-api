package model

import (
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting"
)

func initPrivateOptionMap() {
	common.OptionMap["AlipayNativeEnabled"] = strconv.FormatBool(setting.AlipayNativeEnabled)
	common.OptionMap["AlipayNativeAppID"] = setting.AlipayNativeAppID
	common.OptionMap["AlipayNativeSellerID"] = setting.AlipayNativeSellerID
	common.OptionMap["AlipayNativePrivateKey"] = setting.AlipayNativePrivateKey
	common.OptionMap["AlipayNativePublicKey"] = setting.AlipayNativePublicKey
	common.OptionMap["AlipayNativeAppCert"] = setting.AlipayNativeAppCert
	common.OptionMap["AlipayNativeAlipayCert"] = setting.AlipayNativeAlipayCert
	common.OptionMap["AlipayNativeRootCert"] = setting.AlipayNativeRootCert
	common.OptionMap["AlipayNativeSandbox"] = strconv.FormatBool(setting.AlipayNativeSandbox)
	common.OptionMap["AlipayNativeUnitPrice"] = strconv.FormatFloat(setting.AlipayNativeUnitPrice, 'f', -1, 64)
	common.OptionMap["AlipayNativeMinTopUp"] = strconv.Itoa(setting.AlipayNativeMinTopUp)
	common.OptionMap["RivoEnabled"] = strconv.FormatBool(setting.RivoEnabled)
	common.OptionMap["RivoSandbox"] = strconv.FormatBool(setting.RivoSandbox)
	common.OptionMap["RivoMerchantId"] = setting.RivoMerchantId
	common.OptionMap["RivoSecretKey"] = setting.RivoSecretKey
	common.OptionMap["RivoCurrency"] = setting.RivoCurrency
	common.OptionMap["RivoUnitPrice"] = strconv.FormatFloat(setting.RivoUnitPrice, 'f', -1, 64)
	common.OptionMap["RivoMinTopUp"] = strconv.Itoa(setting.RivoMinTopUp)
	common.OptionMap["RivoMinAmountVND"] = strconv.FormatInt(setting.RivoMinAmountVND, 10)
	common.OptionMap["RivoMaxAmountVND"] = strconv.FormatInt(setting.RivoMaxAmountVND, 10)
	common.OptionMap["RivoNotifyUrl"] = setting.RivoNotifyUrl
	common.OptionMap["RivoReturnUrl"] = setting.RivoReturnUrl
}

func updatePrivateOptionMap(key string, value string) error {
	switch key {
	case "AlipayNativeEnabled":
		setting.AlipayNativeEnabled = value == "true"
	case "AlipayNativeAppID":
		setting.AlipayNativeAppID = value
	case "AlipayNativeSellerID":
		setting.AlipayNativeSellerID = value
	case "AlipayNativePrivateKey":
		setting.AlipayNativePrivateKey = value
	case "AlipayNativePublicKey":
		setting.AlipayNativePublicKey = value
	case "AlipayNativeAppCert":
		setting.AlipayNativeAppCert = value
	case "AlipayNativeAlipayCert":
		setting.AlipayNativeAlipayCert = value
	case "AlipayNativeRootCert":
		setting.AlipayNativeRootCert = value
	case "AlipayNativeSandbox":
		setting.AlipayNativeSandbox = value == "true"
	case "AlipayNativeUnitPrice":
		setting.AlipayNativeUnitPrice, _ = strconv.ParseFloat(value, 64)
	case "AlipayNativeMinTopUp":
		setting.AlipayNativeMinTopUp, _ = strconv.Atoi(value)
	case "RivoEnabled":
		setting.RivoEnabled = value == "true"
	case "RivoSandbox":
		setting.RivoSandbox = value == "true"
	case "RivoMerchantId":
		setting.RivoMerchantId = value
	case "RivoSecretKey":
		setting.RivoSecretKey = value
	case "RivoCurrency":
		setting.RivoCurrency = value
	case "RivoUnitPrice":
		setting.RivoUnitPrice, _ = strconv.ParseFloat(value, 64)
	case "RivoMinTopUp":
		setting.RivoMinTopUp, _ = strconv.Atoi(value)
	case "RivoMinAmountVND":
		if parsed, parseErr := strconv.ParseInt(strings.TrimSpace(value), 10, 64); parseErr == nil && parsed > 0 {
			setting.RivoMinAmountVND = parsed
		} else {
			setting.RivoMinAmountVND = setting.DefaultRivoMinAmountVND
		}
	case "RivoMaxAmountVND":
		if parsed, parseErr := strconv.ParseInt(strings.TrimSpace(value), 10, 64); parseErr == nil && parsed > 0 {
			setting.RivoMaxAmountVND = parsed
		} else {
			setting.RivoMaxAmountVND = setting.DefaultRivoMaxAmountVND
		}
	case "RivoNotifyUrl":
		setting.RivoNotifyUrl = value
	case "RivoReturnUrl":
		setting.RivoReturnUrl = value
	}
	return nil
}
