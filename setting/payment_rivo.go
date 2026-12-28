package setting

const (
	DefaultRivoMinAmountVND int64 = 500000
	DefaultRivoMaxAmountVND int64 = 299000000
)

var (
	RivoEnabled      bool
	RivoSandbox      bool
	RivoMerchantId   string
	RivoSecretKey    string
	RivoCurrency     string  = "VND"
	RivoUnitPrice    float64 = 25500
	RivoMinTopUp     int     = 20
	RivoMinAmountVND int64   = DefaultRivoMinAmountVND
	RivoMaxAmountVND int64   = DefaultRivoMaxAmountVND
	RivoNotifyUrl    string
	RivoReturnUrl    string
)

// GetRivoAmountBoundsVND returns the effective single-transaction VND bounds.
// Invalid values (<= 0 or min > max) fall back to the built-in defaults.
func GetRivoAmountBoundsVND() (int64, int64) {
	minAmount := RivoMinAmountVND
	if minAmount <= 0 {
		minAmount = DefaultRivoMinAmountVND
	}
	maxAmount := RivoMaxAmountVND
	if maxAmount <= 0 {
		maxAmount = DefaultRivoMaxAmountVND
	}
	if minAmount > maxAmount {
		return DefaultRivoMinAmountVND, DefaultRivoMaxAmountVND
	}
	return minAmount, maxAmount
}

func GetRivoMinAmountVND() int64 {
	minAmount, _ := GetRivoAmountBoundsVND()
	return minAmount
}

func GetRivoMaxAmountVND() int64 {
	_, maxAmount := GetRivoAmountBoundsVND()
	return maxAmount
}
