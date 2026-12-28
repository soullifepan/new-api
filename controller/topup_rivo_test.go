package controller

import (
	"bytes"
	"context"
	"crypto/sha512"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupRivoTestEnv(t *testing.T) (*gorm.DB, *model.User) {
	t.Helper()
	initModelListColumnNames(t)
	gin.SetMode(gin.TestMode)
	confirmPaymentComplianceForTest(t)

	oldDB, oldLog, oldRedis, oldType := model.DB, model.LOG_DB, common.RedisEnabled, common.MainDatabaseType()
	oldOptions := common.OptionMap
	oldEnabled := setting.RivoEnabled
	oldSandbox := setting.RivoSandbox
	oldMerchant := setting.RivoMerchantId
	oldSecret := setting.RivoSecretKey
	oldCurrency := setting.RivoCurrency
	oldUnitPrice := setting.RivoUnitPrice
	oldMinTopUp := setting.RivoMinTopUp
	oldMinAmountVND := setting.RivoMinAmountVND
	oldMaxAmountVND := setting.RivoMaxAmountVND
	oldNotifyURL := setting.RivoNotifyUrl
	oldReturnURL := setting.RivoReturnUrl
	oldServerAddr := system_setting.ServerAddress
	oldNewClientForSandbox := newRivoClientForSandbox

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.TopUp{}, &model.Option{}, &model.Log{}, &model.Partner{}, &model.PartnerCommission{}))

	model.DB, model.LOG_DB, common.RedisEnabled = db, db, false
	common.SetMainDatabaseType(common.DatabaseTypeSQLite)
	common.OptionMap = map[string]string{}
	system_setting.ServerAddress = "https://gateway.example.com"

	setting.RivoEnabled = true
	setting.RivoSandbox = true
	setting.RivoMerchantId = "MCH_RIVO_001"
	setting.RivoSecretKey = "rivo-test-secret-key"
	setting.RivoCurrency = "VND"
	setting.RivoUnitPrice = 25500
	setting.RivoMinTopUp = 20
	setting.RivoMinAmountVND = setting.DefaultRivoMinAmountVND
	setting.RivoMaxAmountVND = setting.DefaultRivoMaxAmountVND
	setting.RivoNotifyUrl = ""
	setting.RivoReturnUrl = ""

	t.Cleanup(func() {
		model.DB, model.LOG_DB, common.RedisEnabled = oldDB, oldLog, oldRedis
		common.SetMainDatabaseType(oldType)
		common.OptionMap = oldOptions
		setting.RivoEnabled = oldEnabled
		setting.RivoSandbox = oldSandbox
		setting.RivoMerchantId = oldMerchant
		setting.RivoSecretKey = oldSecret
		setting.RivoCurrency = oldCurrency
		setting.RivoUnitPrice = oldUnitPrice
		setting.RivoMinTopUp = oldMinTopUp
		setting.RivoMinAmountVND = oldMinAmountVND
		setting.RivoMaxAmountVND = oldMaxAmountVND
		setting.RivoNotifyUrl = oldNotifyURL
		setting.RivoReturnUrl = oldReturnURL
		system_setting.ServerAddress = oldServerAddr
		newRivoClientForSandbox = oldNewClientForSandbox
		_ = sqlDB.Close()
	})

	user := &model.User{
		Id:       42,
		Username: "rivo_tester",
		Email:    "tester@cines.ai",
		Group:    "default",
		AffCode:  "rivo_aff_42",
	}
	require.NoError(t, db.Create(user).Error)
	return db, user
}

func TestRivoSignAndVerifyRawJSONPreservesTrailingZeros(t *testing.T) {
	secret := "test-secret-123"

	// Verify ASCII full-key sorting and exclusion of sign, null, empty, and whitespace-only values.
	rawPayload := []byte(`{
		"mchId": "M001",
		"tradeNo": "RIVO-1",
		"amount": 100000.00,
		"pidAmount": 100000.00,
		"currency": "VND",
		"payStatus": 1,
		"emptyStr": "",
		"blankStr": "   ",
		"nullField": null
	}`)

	expectedCanonical := "amount=100000.00&currency=VND&mchId=M001&payStatus=1&pidAmount=100000.00&tradeNo=RIVO-1&key=" + secret
	sum := sha512.Sum512([]byte(expectedCanonical))
	expectedSign := hex.EncodeToString(sum[:])

	fields, err := service.RivoExtractRawJSONFields(rawPayload)
	require.NoError(t, err)
	assert.Equal(t, "100000.00", fields["amount"])
	assert.Equal(t, "100000.00", fields["pidAmount"])
	assert.NotContains(t, fields, "emptyStr")
	assert.NotContains(t, fields, "blankStr")
	assert.NotContains(t, fields, "nullField")
	assert.Equal(t, expectedSign, service.RivoSignParams(fields, secret))

	// Inject valid signature into raw JSON with .00 trailing zeros and verify.
	signedRaw := []byte(fmt.Sprintf(`{"mchId":"M001","tradeNo":"RIVO-1","amount":100000.00,"pidAmount":100000.00,"currency":"VND","payStatus":1,"emptyStr":"","blankStr":"  ","nullField":null,"sign":"%s"}`, expectedSign))
	verified, err := service.RivoVerifyRawJSON(signedRaw, secret)
	require.NoError(t, err)
	assert.Equal(t, "100000.00", verified["amount"])

	// If float64 had been used to sign (dropping .00 to 100000), verification against raw .00 JSON must fail.
	floatDroppedCanonical := "amount=100000&currency=VND&mchId=M001&payStatus=1&pidAmount=100000&tradeNo=RIVO-1&key=" + secret
	badSum := sha512.Sum512([]byte(floatDroppedCanonical))
	badSignedRaw := []byte(fmt.Sprintf(`{"mchId":"M001","tradeNo":"RIVO-1","amount":100000.00,"pidAmount":100000.00,"currency":"VND","payStatus":1,"sign":"%s"}`, hex.EncodeToString(badSum[:])))
	_, err = service.RivoVerifyRawJSON(badSignedRaw, secret)
	require.Error(t, err)
}

func TestRivoAvailabilityAndTopUpInfo(t *testing.T) {
	setupRivoTestEnv(t)

	require.True(t, isRivoTopUpEnabled())
	require.True(t, isRivoWebhookEnabled())

	setting.RivoEnabled = false
	require.False(t, isRivoTopUpEnabled())
	require.True(t, isRivoWebhookEnabled())

	setting.RivoEnabled = true
	setting.RivoSecretKey = ""
	require.False(t, isRivoTopUpEnabled())
	require.False(t, isRivoWebhookEnabled())

	setting.RivoSecretKey = "rivo-test-secret-key"
	setting.RivoUnitPrice = 25500
	setting.RivoMinTopUp = 10 // ceil(500000/25500) = 20 should take precedence

	engine := gin.New()
	engine.GET("/api/user/topup/info", GetTopUpInfo)
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/user/topup/info", nil))
	require.Equal(t, http.StatusOK, rec.Code)

	var resp struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(rec.Body.Bytes(), &resp))
	require.True(t, resp.Success)
	assert.Equal(t, true, resp.Data["enable_rivo_topup"])
	assert.Equal(t, float64(20), resp.Data["rivo_min_topup"])
	assert.Equal(t, float64(11725), resp.Data["rivo_max_topup"]) // floor(299000000/25500)
	assert.Equal(t, float64(25500), resp.Data["rivo_unit_price"])
	assert.Equal(t, "VND", resp.Data["rivo_currency"])
	assert.Equal(t, true, resp.Data["rivo_sandbox"])
	assert.Equal(t, float64(setting.RivoMinAmountVND), resp.Data["rivo_min_vnd"])
	assert.Equal(t, float64(setting.RivoMaxAmountVND), resp.Data["rivo_max_vnd"])

	// RivoSecretKey must be masked from GET /api/option/.
	common.OptionMap["RivoMerchantId"] = setting.RivoMerchantId
	common.OptionMap["RivoSecretKey"] = setting.RivoSecretKey
	optRec := httptest.NewRecorder()
	optCtx, _ := gin.CreateTestContext(optRec)
	optCtx.Request = httptest.NewRequest(http.MethodGet, "/api/option/", nil)
	GetOptions(optCtx)
	var optResp struct {
		Success bool           `json:"success"`
		Data    []model.Option `json:"data"`
	}
	require.NoError(t, common.Unmarshal(optRec.Body.Bytes(), &optResp))
	require.True(t, optResp.Success)
	optMap := make(map[string]string, len(optResp.Data))
	for _, opt := range optResp.Data {
		optMap[opt.Key] = opt.Value
	}
	assert.Equal(t, setting.RivoMerchantId, optMap["RivoMerchantId"])
	assert.NotContains(t, optMap, "RivoSecretKey")
}

func TestRivoAmountBoundsValidation(t *testing.T) {
	setupRivoTestEnv(t)
	setting.RivoUnitPrice = 25000
	setting.RivoMinTopUp = 1 // let VND floor (500,000 => 20 units) govern

	engine := gin.New()
	engine.POST("/api/user/rivo/amount", func(c *gin.Context) {
		c.Set("id", 42)
		RequestRivoAmount(c)
	})

	cases := []struct {
		name        string
		amount      int64
		wantMessage string
		wantData    string
	}{
		{"below 500k VND", 19, "error", ""},
		{"exact 500k VND", 20, "success", "500000"},
		{"exact 299M VND", 11960, "success", "299000000"},
		{"above 299M VND", 11961, "error", ""},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			body := fmt.Sprintf(`{"amount":%d}`, tc.amount)
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/user/rivo/amount", strings.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			engine.ServeHTTP(rec, req)
			require.Equal(t, http.StatusOK, rec.Code)

			var resp struct {
				Message string `json:"message"`
				Data    string `json:"data"`
			}
			require.NoError(t, common.Unmarshal(rec.Body.Bytes(), &resp))
			assert.Equal(t, tc.wantMessage, resp.Message, rec.Body.String())
			if tc.wantData != "" {
				assert.Equal(t, tc.wantData, resp.Data)
			}
		})
	}
}

func TestRivoCreateOrderPayAndQueryVersion12(t *testing.T) {
	db, user := setupRivoTestEnv(t)
	user.Username = ""
	user.Email = ""
	require.NoError(t, db.Save(user).Error)

	var capturedCreate map[string]any
	var capturedQuery map[string]string

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/gateway/pay/first/order/create":
			require.Equal(t, http.MethodPost, r.Method)
			require.NoError(t, common.DecodeJson(r.Body, &capturedCreate))

			tradeNo, _ := capturedCreate["tradeNo"].(string)
			dataFields := map[string]string{
				"mchId":         setting.RivoMerchantId,
				"tradeNo":       tradeNo,
				"outTradeNo":    "RIVO_UPSTREAM_001",
				"amount":        "510000.00",
				"orderDate":     "1700000000000",
				"cashierUrl":    "https://pay.toprivo.com/c/1",
				"qrcode":        "000201010212...",
				"bankAccountNo": "1234567890",
				"bankName":      "Vietcombank",
				"accountName":   "RIVO PAY",
				"payStatus":     "0",
			}
			sign := service.RivoSignParams(dataFields, setting.RivoSecretKey)
			respJSON := fmt.Sprintf(`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","outTradeNo":"RIVO_UPSTREAM_001","amount":510000.00,"orderDate":1700000000000,"cashierUrl":"https://pay.toprivo.com/c/1","qrcode":"000201010212...","bankAccountNo":"1234567890","bankName":"Vietcombank","accountName":"RIVO PAY","payStatus":0,"sign":"%s"}}`,
				setting.RivoMerchantId, tradeNo, sign)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(respJSON))

		case "/gateway/pay/first/order/query":
			require.Equal(t, http.MethodGet, r.Method)
			capturedQuery = map[string]string{}
			for k, vals := range r.URL.Query() {
				if len(vals) > 0 {
					capturedQuery[k] = vals[0]
				}
			}
			expectedSign := service.RivoSignParams(capturedQuery, setting.RivoSecretKey)
			require.Equal(t, expectedSign, capturedQuery["sign"])
			require.Equal(t, "1.2", capturedQuery["version"])

			tradeNo := capturedQuery["tradeNo"]
			dataFields := map[string]string{
				"mchId":      setting.RivoMerchantId,
				"tradeNo":    tradeNo,
				"outTradeNo": "RIVO_UPSTREAM_001",
				"amount":     "510000.00",
				"currency":   "VND",
				"payStatus":  "1",
				"payTime":    "1700000060000",
			}
			sign := service.RivoSignParams(dataFields, setting.RivoSecretKey)
			respJSON := fmt.Sprintf(`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","outTradeNo":"RIVO_UPSTREAM_001","amount":510000.00,"currency":"VND","payStatus":1,"payTime":1700000060000,"sign":"%s"}}`,
				setting.RivoMerchantId, tradeNo, sign)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(respJSON))

		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer upstream.Close()

	newRivoClientForSandbox = func(bool) (*service.RivoClient, error) {
		return &service.RivoClient{
			BaseURL:    upstream.URL,
			MerchantID: setting.RivoMerchantId,
			SecretKey:  setting.RivoSecretKey,
			HTTPClient: upstream.Client(),
		}, nil
	}

	engine := gin.New()
	engine.POST("/api/user/rivo/pay", func(c *gin.Context) {
		c.Set("id", user.Id)
		RequestRivoPay(c)
	})
	engine.GET("/api/user/rivo/order/:trade_no", func(c *gin.Context) {
		c.Set("id", user.Id)
		GetRivoOrder(c)
	})

	// 1. Create order (20 units * 25500 = 510000 VND)
	payRec := httptest.NewRecorder()
	payReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/pay", strings.NewReader(`{"amount":20}`))
	payReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(payRec, payReq)
	require.Equal(t, http.StatusOK, payRec.Code)

	var payResp struct {
		Message string         `json:"message"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(payRec.Body.Bytes(), &payResp))
	require.Equal(t, "success", payResp.Message)
	tradeNo, _ := payResp.Data["trade_no"].(string)
	require.NotEmpty(t, tradeNo)
	assert.Equal(t, "RIVO_UPSTREAM_001", payResp.Data["out_trade_no"])
	assert.Equal(t, "000201010212...", payResp.Data["qr_code"])
	assert.Equal(t, "https://pay.toprivo.com/c/1", payResp.Data["cashier_url"])
	assert.Equal(t, "1234567890", payResp.Data["bank_account_no"])
	assert.Equal(t, "Vietcombank", payResp.Data["bank_name"])
	assert.Equal(t, "RIVO PAY", payResp.Data["account_name"])
	assert.Equal(t, "510000", payResp.Data["amount"])
	assert.Equal(t, "VND", payResp.Data["currency"])
	assert.Equal(t, true, payResp.Data["sandbox"])

	// Verify fallback payer fields and absence of extraData.
	assert.Equal(t, rivoDefaultPayerName, capturedCreate["name"])
	assert.Equal(t, rivoDefaultPayerEmail, capturedCreate["email"])
	assert.Equal(t, rivoDefaultPayerPhone, capturedCreate["phone"])
	assert.Equal(t, rivoDefaultPayerCity, capturedCreate["city"])
	assert.Equal(t, rivoDefaultPayerAddress, capturedCreate["address"])
	assert.Equal(t, "1.4", capturedCreate["version"])
	assert.Equal(t, "SHA512", capturedCreate["signType"])
	assert.Equal(t, "01", capturedCreate["paymentMethod"])
	assert.Equal(t, "https://gateway.example.com/api/rivo/webhook", capturedCreate["notifyUrl"])
	assert.NotContains(t, capturedCreate, "extraData")

	// 2. Another user cannot query this order.
	otherEngine := gin.New()
	otherEngine.GET("/api/user/rivo/order/:trade_no", func(c *gin.Context) {
		c.Set("id", user.Id+100)
		GetRivoOrder(c)
	})
	otherRec := httptest.NewRecorder()
	otherEngine.ServeHTTP(otherRec, httptest.NewRequest(http.MethodGet, "/api/user/rivo/order/"+tradeNo, nil))
	assert.Equal(t, http.StatusNotFound, otherRec.Code)

	// 3. Active order query (version=1.2) settles the order and credits quota.
	queryRec := httptest.NewRecorder()
	engine.ServeHTTP(queryRec, httptest.NewRequest(http.MethodGet, "/api/user/rivo/order/"+tradeNo, nil))
	require.Equal(t, http.StatusOK, queryRec.Code)

	var queryResp struct {
		Message string `json:"message"`
		Data    struct {
			TradeNo string `json:"trade_no"`
			Status  string `json:"status"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(queryRec.Body.Bytes(), &queryResp))
	assert.Equal(t, "success", queryResp.Message)
	assert.Equal(t, common.TopUpStatusSuccess, queryResp.Data.Status)
	assert.Equal(t, "1.2", capturedQuery["version"])

	var reloadedUser model.User
	require.NoError(t, db.First(&reloadedUser, user.Id).Error)
	assert.Equal(t, int(20*common.QuotaPerUnit), reloadedUser.Quota)
}

func TestRivoWebhookVerificationAmountGuardAndIdempotency(t *testing.T) {
	db, user := setupRivoTestEnv(t)

	order := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-WEBHOOK-001",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	require.NoError(t, order.Insert())

	engine := gin.New()
	engine.POST("/api/rivo/webhook", RivoWebhook)

	signBody := func(amountLit, pidAmountLit string, payStatus int) []byte {
		fields := map[string]string{
			"mchId":      setting.RivoMerchantId,
			"tradeNo":    order.TradeNo,
			"outTradeNo": "UP_999",
			"amount":     amountLit,
			"pidAmount":  pidAmountLit,
			"currency":   "VND",
			"orderDate":  "1700000000000",
			"payTime":    "1700000060000",
			"payStatus":  fmt.Sprintf("%d", payStatus),
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		return []byte(fmt.Sprintf(`{"mchId":"%s","tradeNo":"%s","outTradeNo":"UP_999","amount":%s,"pidAmount":%s,"currency":"VND","orderDate":1700000000000,"payTime":1700000060000,"payStatus":%d,"sign":"%s"}`,
			setting.RivoMerchantId, order.TradeNo, amountLit, pidAmountLit, payStatus, sig))
	}

	// 1. Tampered signature is rejected.
	badSigRec := httptest.NewRecorder()
	engine.ServeHTTP(badSigRec, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader([]byte(`{"mchId":"MCH_RIVO_001","tradeNo":"RIVO-WEBHOOK-001","amount":510000.00,"currency":"VND","payStatus":1,"sign":"deadbeef"}`))))
	assert.Equal(t, http.StatusBadRequest, badSigRec.Code)

	// 2. pidAmount != amount is intercepted and does NOT credit or return "ok".
	mismatchRec := httptest.NewRecorder()
	engine.ServeHTTP(mismatchRec, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(signBody("510000.00", "500000.00", 1))))
	assert.Equal(t, http.StatusBadRequest, mismatchRec.Code)
	assert.NotEqual(t, "ok", mismatchRec.Body.String())

	var u model.User
	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Zero(t, u.Quota)

	// 3. Valid webhook with .00 trailing zeros credits once and returns plain text "ok".
	validBody := signBody("510000.00", "510000.00", 1)
	okRec1 := httptest.NewRecorder()
	engine.ServeHTTP(okRec1, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(validBody)))
	assert.Equal(t, http.StatusOK, okRec1.Code)
	assert.Equal(t, "ok", okRec1.Body.String())

	// 4. Duplicate webhook is idempotent: returns plain text "ok" and does NOT double-credit.
	okRec2 := httptest.NewRecorder()
	engine.ServeHTTP(okRec2, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(validBody)))
	assert.Equal(t, http.StatusOK, okRec2.Code)
	assert.Equal(t, "ok", okRec2.Body.String())

	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, int(20*common.QuotaPerUnit), u.Quota)

	// 5. Failed webhook (payStatus=2) marks a pending order as failed and returns "ok".
	failOrder := &model.TopUp{
		UserId: user.Id, Amount: 20, Money: 510000, TradeNo: "RIVO-WEBHOOK-FAIL",
		PaymentMethod: model.PaymentMethodRivo, PaymentProvider: model.PaymentProviderRivo,
		CreateTime: time.Now().Unix(), Status: common.TopUpStatusPending, PaidCurrency: "VND", PaidSandbox: true,
	}
	require.NoError(t, failOrder.Insert())
	failFields := map[string]string{
		"mchId":     setting.RivoMerchantId,
		"tradeNo":   failOrder.TradeNo,
		"amount":    "510000.00",
		"currency":  "VND",
		"payStatus": "2",
	}
	failSig := service.RivoSignParams(failFields, setting.RivoSecretKey)
	failBody := []byte(fmt.Sprintf(`{"mchId":"%s","tradeNo":"%s","amount":510000.00,"currency":"VND","payStatus":2,"sign":"%s"}`, setting.RivoMerchantId, failOrder.TradeNo, failSig))
	failRec := httptest.NewRecorder()
	engine.ServeHTTP(failRec, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(failBody)))
	assert.Equal(t, http.StatusOK, failRec.Code)
	assert.Equal(t, "ok", failRec.Body.String())
	assert.Equal(t, common.TopUpStatusFailed, model.GetTopUpByTradeNo(failOrder.TradeNo).Status)
}

func TestRivoReconcileExpiresUnpaidAndCreditsPaid(t *testing.T) {
	db, user := setupRivoTestEnv(t)

	oldTime := time.Now().Add(-45 * time.Minute).Unix()
	paidOrder := &model.TopUp{
		UserId: user.Id, Amount: 20, Money: 510000, TradeNo: "RIVO-REC-PAID",
		PaymentMethod: model.PaymentMethodRivo, PaymentProvider: model.PaymentProviderRivo,
		CreateTime: oldTime, Status: common.TopUpStatusPending, PaidCurrency: "VND", PaidSandbox: true,
	}
	unpaidOrder := &model.TopUp{
		UserId: user.Id, Amount: 20, Money: 510000, TradeNo: "RIVO-REC-UNPAID",
		PaymentMethod: model.PaymentMethodRivo, PaymentProvider: model.PaymentProviderRivo,
		CreateTime: oldTime, Status: common.TopUpStatusPending, PaidCurrency: "VND", PaidSandbox: true,
	}
	require.NoError(t, paidOrder.Insert())
	require.NoError(t, unpaidOrder.Insert())

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tradeNo := r.URL.Query().Get("tradeNo")
		payStatus := "0"
		if tradeNo == paidOrder.TradeNo {
			payStatus = "1"
		}
		fields := map[string]string{
			"mchId":     setting.RivoMerchantId,
			"tradeNo":   tradeNo,
			"amount":    "510000.00",
			"currency":  "VND",
			"payStatus": payStatus,
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","amount":510000.00,"currency":"VND","payStatus":%s,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, payStatus, sig)))
	}))
	defer upstream.Close()

	client := &service.RivoClient{
		BaseURL:    upstream.URL,
		MerchantID: setting.RivoMerchantId,
		SecretKey:  setting.RivoSecretKey,
		HTTPClient: upstream.Client(),
	}

	require.True(t, (rivoReconcileHandler{}).Enabled())
	require.NoError(t, reconcileRivoOrder(context.Background(), client, paidOrder, "", true))
	require.NoError(t, reconcileRivoOrder(context.Background(), client, unpaidOrder, "", true))

	assert.Equal(t, common.TopUpStatusSuccess, model.GetTopUpByTradeNo(paidOrder.TradeNo).Status)
	assert.Equal(t, common.TopUpStatusExpired, model.GetTopUpByTradeNo(unpaidOrder.TradeNo).Status)

	var u model.User
	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, int(20*common.QuotaPerUnit), u.Quota)
	_ = operation_setting.CurrentComplianceTermsVersion
}

func TestRivoQueryWithoutCurrencyAndStringAmountFormats(t *testing.T) {
	db, user := setupRivoTestEnv(t)

	// Case 1: GetRivoOrder settles when sandbox query omits currency, includes null extra fields,
	// and returns string amount "500000.00" matching local 500000.
	order := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           500000,
		TradeNo:         "RIVO-QUERY-NOCURR-001",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
		PaidAmount:      "500000",
		PaidCurrency:    "",
		PaidSandbox:     true,
	}
	require.NoError(t, order.Insert())

	// Case 2: Reconcile rejects when query returns a non-empty mismatched currency.
	mismatchCurrencyOrder := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           500000,
		TradeNo:         "RIVO-QUERY-BADCURR-002",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Add(-45 * time.Minute).Unix(),
		Status:          common.TopUpStatusPending,
		PaidAmount:      "500000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	require.NoError(t, mismatchCurrencyOrder.Insert())

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tradeNo := r.URL.Query().Get("tradeNo")
		w.Header().Set("Content-Type", "application/json")
		if tradeNo == mismatchCurrencyOrder.TradeNo {
			fields := map[string]string{
				"mchId":     setting.RivoMerchantId,
				"tradeNo":   tradeNo,
				"amount":    "500000.00",
				"currency":  "USD",
				"payStatus": "1",
			}
			sig := service.RivoSignParams(fields, setting.RivoSecretKey)
			_, _ = w.Write([]byte(fmt.Sprintf(
				`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","amount":"500000.00","currency":"USD","payStatus":1,"sign":"%s"}}`,
				setting.RivoMerchantId, tradeNo, sig,
			)))
			return
		}

		// Real sandbox query response shape: no currency field, null extra fields, string decimal amount.
		fields := map[string]string{
			"mchId":      setting.RivoMerchantId,
			"tradeNo":    tradeNo,
			"outTradeNo": "RIVO_SANDBOX_001",
			"amount":     "500000.00",
			"payStatus":  "1",
			"payTime":    "1700000060000",
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		_, _ = w.Write([]byte(fmt.Sprintf(
			`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","outTradeNo":"RIVO_SANDBOX_001","amount":"500000.00","pidAmount":null,"transactionNo":null,"transferAmount":null,"payStatus":1,"payTime":1700000060000,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, sig,
		)))
	}))
	defer upstream.Close()

	client := &service.RivoClient{
		BaseURL:    upstream.URL,
		MerchantID: setting.RivoMerchantId,
		SecretKey:  setting.RivoSecretKey,
		HTTPClient: upstream.Client(),
	}
	newRivoClientForSandbox = func(bool) (*service.RivoClient, error) {
		return client, nil
	}

	engine := gin.New()
	engine.GET("/api/user/rivo/order/:trade_no", func(c *gin.Context) {
		c.Set("id", user.Id)
		GetRivoOrder(c)
	})
	engine.POST("/api/rivo/webhook", RivoWebhook)

	// GetRivoOrder settles order when currency is omitted and amount is "500000.00".
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/user/rivo/order/"+order.TradeNo, nil))
	require.Equal(t, http.StatusOK, rec.Code)

	settled := model.GetTopUpByTradeNo(order.TradeNo)
	require.NotNil(t, settled)
	assert.Equal(t, common.TopUpStatusSuccess, settled.Status)
	assert.Equal(t, "VND", settled.PaidCurrency)

	var u model.User
	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, int(20*common.QuotaPerUnit), u.Quota)

	// Reconcile rejects mismatched non-empty currency.
	err := reconcileRivoOrder(context.Background(), client, mismatchCurrencyOrder, "", true)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "currency mismatch")
	assert.Equal(t, common.TopUpStatusPending, model.GetTopUpByTradeNo(mismatchCurrencyOrder.TradeNo).Status)

	// Webhook still strictly requires currency == "VND".
	noCurrWebhookFields := map[string]string{
		"mchId":     setting.RivoMerchantId,
		"tradeNo":   mismatchCurrencyOrder.TradeNo,
		"amount":    "500000.00",
		"payStatus": "1",
	}
	noCurrSig := service.RivoSignParams(noCurrWebhookFields, setting.RivoSecretKey)
	noCurrBody := []byte(fmt.Sprintf(
		`{"mchId":"%s","tradeNo":"%s","amount":"500000.00","payStatus":1,"sign":"%s"}`,
		setting.RivoMerchantId, mismatchCurrencyOrder.TradeNo, noCurrSig,
	))
	whRec := httptest.NewRecorder()
	engine.ServeHTTP(whRec, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(noCurrBody)))
	assert.Equal(t, http.StatusBadRequest, whRec.Code)
	assert.Equal(t, common.TopUpStatusPending, model.GetTopUpByTradeNo(mismatchCurrencyOrder.TradeNo).Status)
}

func TestRivoAmountFormatComparison(t *testing.T) {
	order := &model.TopUp{Money: 500000}

	cases := []struct {
		name      string
		amount    string
		pidAmount string
		wantErr   bool
	}{
		{"integer string without pidAmount", "500000", "", false},
		{"decimal string without pidAmount", "500000.00", "", false},
		{"integer string and decimal pidAmount", "500000", "500000.00", false},
		{"decimal string and integer pidAmount", "500000.00", "500000", false},
		{"amount mismatch", "500000.01", "", true},
		{"pidAmount mismatch", "500000.00", "499999.00", true},
		{"missing amount", "", "500000", true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := rivoAmountMatchesOrder(order, tc.amount, tc.pidAmount)
			if tc.wantErr {
				require.Error(t, err)
			} else {
				require.NoError(t, err)
			}
		})
	}
}

func TestRivoConfigurableVNDLimitsAndChannelIsolation(t *testing.T) {
	_, user := setupRivoTestEnv(t)

	oldAlipayEnabled := setting.AlipayNativeEnabled
	oldAlipayMinTopUp := setting.AlipayNativeMinTopUp
	oldAlipayUnitPrice := setting.AlipayNativeUnitPrice
	oldStripeMinTopUp := setting.StripeMinTopUp
	oldWaffoMinTopUp := setting.WaffoMinTopUp
	oldWaffoPancakeMinTopUp := setting.WaffoPancakeMinTopUp
	oldEpayMinTopUp := operation_setting.MinTopUp
	t.Cleanup(func() {
		setting.AlipayNativeEnabled = oldAlipayEnabled
		setting.AlipayNativeMinTopUp = oldAlipayMinTopUp
		setting.AlipayNativeUnitPrice = oldAlipayUnitPrice
		setting.StripeMinTopUp = oldStripeMinTopUp
		setting.WaffoMinTopUp = oldWaffoMinTopUp
		setting.WaffoPancakeMinTopUp = oldWaffoPancakeMinTopUp
		operation_setting.MinTopUp = oldEpayMinTopUp
	})

	setting.AlipayNativeEnabled = true
	setting.AlipayNativeMinTopUp = 1
	setting.AlipayNativeUnitPrice = 7.3
	setting.StripeMinTopUp = 2
	setting.WaffoMinTopUp = 3
	setting.WaffoPancakeMinTopUp = 5
	operation_setting.MinTopUp = 1

	// Configure Rivo minimum VND to 100,000 via model.UpdateOption.
	require.NoError(t, model.UpdateOption("RivoMinAmountVND", "100000"))
	require.NoError(t, model.UpdateOption("RivoMaxAmountVND", "5000000"))
	setting.RivoUnitPrice = 25000
	setting.RivoMinTopUp = 1

	var capturedCreate map[string]any
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, "/gateway/pay/first/order/create", r.URL.Path)
		require.NoError(t, common.DecodeJson(r.Body, &capturedCreate))

		tradeNo, _ := capturedCreate["tradeNo"].(string)
		dataFields := map[string]string{
			"mchId":      setting.RivoMerchantId,
			"tradeNo":    tradeNo,
			"outTradeNo": "RIVO_UPSTREAM_100K",
			"amount":     "100000.00",
			"orderDate":  "1700000000000",
			"cashierUrl": "https://pay.toprivo.com/c/100k",
			"qrcode":     "000201010212...",
			"payStatus":  "0",
		}
		sign := service.RivoSignParams(dataFields, setting.RivoSecretKey)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(
			`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","outTradeNo":"RIVO_UPSTREAM_100K","amount":100000.00,"orderDate":1700000000000,"cashierUrl":"https://pay.toprivo.com/c/100k","qrcode":"000201010212...","payStatus":0,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, sign,
		)))
	}))
	defer upstream.Close()

	newRivoClientForSandbox = func(bool) (*service.RivoClient, error) {
		return &service.RivoClient{
			BaseURL:    upstream.URL,
			MerchantID: setting.RivoMerchantId,
			SecretKey:  setting.RivoSecretKey,
			HTTPClient: upstream.Client(),
		}, nil
	}

	engine := gin.New()
	engine.GET("/api/user/topup/info", GetTopUpInfo)
	engine.POST("/api/user/rivo/amount", func(c *gin.Context) {
		c.Set("id", user.Id)
		RequestRivoAmount(c)
	})
	engine.POST("/api/user/rivo/pay", func(c *gin.Context) {
		c.Set("id", user.Id)
		RequestRivoPay(c)
	})

	// 1. GetTopUpInfo reflects updated Rivo bounds while keeping other channels isolated.
	infoRec := httptest.NewRecorder()
	engine.ServeHTTP(infoRec, httptest.NewRequest(http.MethodGet, "/api/user/topup/info", nil))
	require.Equal(t, http.StatusOK, infoRec.Code)

	var infoResp struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(infoRec.Body.Bytes(), &infoResp))
	require.True(t, infoResp.Success)
	assert.Equal(t, float64(100000), infoResp.Data["rivo_min_vnd"])
	assert.Equal(t, float64(5000000), infoResp.Data["rivo_max_vnd"])
	assert.Equal(t, float64(4), infoResp.Data["rivo_min_topup"])   // ceil(100000 / 25000)
	assert.Equal(t, float64(200), infoResp.Data["rivo_max_topup"]) // floor(5000000 / 25000)
	assert.Equal(t, float64(1), infoResp.Data["alipay_native_min_topup"])
	assert.Equal(t, float64(1), infoResp.Data["min_topup"])
	assert.Equal(t, float64(2), infoResp.Data["stripe_min_topup"])
	assert.Equal(t, float64(3), infoResp.Data["waffo_min_topup"])
	assert.Equal(t, float64(5), infoResp.Data["waffo_pancake_min_topup"])

	// 2. RequestRivoAmount allows 4 units (100,000 VND) and rejects 3 units (75,000 VND).
	okAmtRec := httptest.NewRecorder()
	okAmtReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/amount", strings.NewReader(`{"amount":4}`))
	okAmtReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(okAmtRec, okAmtReq)
	require.Equal(t, http.StatusOK, okAmtRec.Code)
	var amtResp struct {
		Message string `json:"message"`
		Data    string `json:"data"`
	}
	require.NoError(t, common.Unmarshal(okAmtRec.Body.Bytes(), &amtResp))
	assert.Equal(t, "success", amtResp.Message)
	assert.Equal(t, "100000", amtResp.Data)

	lowAmtRec := httptest.NewRecorder()
	lowAmtReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/amount", strings.NewReader(`{"amount":3}`))
	lowAmtReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(lowAmtRec, lowAmtReq)
	require.Equal(t, http.StatusOK, lowAmtRec.Code)
	require.NoError(t, common.Unmarshal(lowAmtRec.Body.Bytes(), &amtResp))
	assert.Equal(t, "error", amtResp.Message)

	// 3. RequestRivoPay succeeds for 100,000 VND.
	payRec := httptest.NewRecorder()
	payReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/pay", strings.NewReader(`{"amount":4}`))
	payReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(payRec, payReq)
	require.Equal(t, http.StatusOK, payRec.Code)
	var payResp struct {
		Message string         `json:"message"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(payRec.Body.Bytes(), &payResp))
	require.Equal(t, "success", payResp.Message)
	assert.Equal(t, "100000", payResp.Data["amount"])
	assert.Equal(t, float64(100000), capturedCreate["amount"])

	// 4. Invalid bounds (<= 0 or min > max) fall back to defaults safely.
	setting.RivoMinAmountVND = 0
	assert.Equal(t, setting.DefaultRivoMinAmountVND, setting.GetRivoMinAmountVND())
	setting.RivoMinAmountVND = 6000000
	setting.RivoMaxAmountVND = 5000000
	assert.Equal(t, setting.DefaultRivoMinAmountVND, setting.GetRivoMinAmountVND())
	assert.Equal(t, setting.DefaultRivoMaxAmountVND, setting.GetRivoMaxAmountVND())
}

func TestRivoLatePaymentWebhookAndExpiredReconcile(t *testing.T) {
	db, user := setupRivoTestEnv(t)

	expiredOrder := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-LATE-EXPIRED-001",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Add(-2 * time.Hour).Unix(),
		Status:          common.TopUpStatusExpired,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	failedOrder := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-LATE-FAILED-002",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Add(-1 * time.Hour).Unix(),
		Status:          common.TopUpStatusFailed,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	reconcileExpiredOrder := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-REC-EXPIRED-003",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Add(-3 * time.Hour).Unix(),
		Status:          common.TopUpStatusExpired,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	staleExpiredOrder := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-REC-STALE-004",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Add(-36 * time.Hour).Unix(),
		Status:          common.TopUpStatusExpired,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	for _, o := range []*model.TopUp{expiredOrder, failedOrder, reconcileExpiredOrder, staleExpiredOrder} {
		require.NoError(t, o.Insert())
	}

	engine := gin.New()
	engine.POST("/api/rivo/webhook", RivoWebhook)

	signSuccessWebhook := func(tradeNo string) []byte {
		fields := map[string]string{
			"mchId":     setting.RivoMerchantId,
			"tradeNo":   tradeNo,
			"amount":    "510000.00",
			"pidAmount": "510000.00",
			"currency":  "VND",
			"payStatus": "1",
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		return []byte(fmt.Sprintf(
			`{"mchId":"%s","tradeNo":"%s","amount":510000.00,"pidAmount":510000.00,"currency":"VND","payStatus":1,"sign":"%s"}`,
			setting.RivoMerchantId, tradeNo, sig,
		))
	}

	// 1. expired -> success webhook credits user.
	rec1 := httptest.NewRecorder()
	engine.ServeHTTP(rec1, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(signSuccessWebhook(expiredOrder.TradeNo))))
	require.Equal(t, http.StatusOK, rec1.Code)
	assert.Equal(t, "ok", rec1.Body.String())
	assert.Equal(t, common.TopUpStatusSuccess, model.GetTopUpByTradeNo(expiredOrder.TradeNo).Status)

	// 2. duplicate delivery on expired->success order does not double-credit.
	rec1Dup := httptest.NewRecorder()
	engine.ServeHTTP(rec1Dup, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(signSuccessWebhook(expiredOrder.TradeNo))))
	require.Equal(t, http.StatusOK, rec1Dup.Code)
	assert.Equal(t, "ok", rec1Dup.Body.String())

	// 3. failed -> success webhook credits user.
	rec2 := httptest.NewRecorder()
	engine.ServeHTTP(rec2, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(signSuccessWebhook(failedOrder.TradeNo))))
	require.Equal(t, http.StatusOK, rec2.Code)
	assert.Equal(t, "ok", rec2.Body.String())
	assert.Equal(t, common.TopUpStatusSuccess, model.GetTopUpByTradeNo(failedOrder.TradeNo).Status)

	var u model.User
	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, int(40*common.QuotaPerUnit), u.Quota)

	// 4. RecentExpiredRivoTopUps finds only recent (<=24h) expired orders and reconcile settles them.
	recentExpired, err := model.RecentExpiredRivoTopUps(0, time.Now().Add(-rivoLateReconcileWindow).Unix())
	require.NoError(t, err)
	require.Len(t, recentExpired, 1)
	assert.Equal(t, reconcileExpiredOrder.TradeNo, recentExpired[0].TradeNo)
	require.True(t, (rivoReconcileHandler{}).Enabled())

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tradeNo := r.URL.Query().Get("tradeNo")
		fields := map[string]string{
			"mchId":     setting.RivoMerchantId,
			"tradeNo":   tradeNo,
			"amount":    "510000.00",
			"currency":  "VND",
			"payStatus": "1",
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(
			`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","amount":510000.00,"currency":"VND","payStatus":1,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, sig,
		)))
	}))
	defer upstream.Close()

	client := &service.RivoClient{
		BaseURL:    upstream.URL,
		MerchantID: setting.RivoMerchantId,
		SecretKey:  setting.RivoSecretKey,
		HTTPClient: upstream.Client(),
	}
	require.NoError(t, reconcileRivoOrder(context.Background(), client, &recentExpired[0], "", false))
	assert.Equal(t, common.TopUpStatusSuccess, model.GetTopUpByTradeNo(reconcileExpiredOrder.TradeNo).Status)
	assert.Equal(t, common.TopUpStatusExpired, model.GetTopUpByTradeNo(staleExpiredOrder.TradeNo).Status)

	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, int(60*common.QuotaPerUnit), u.Quota)
}

func TestRivoTokensDisplayModeAlignment(t *testing.T) {
	db, user := setupRivoTestEnv(t)

	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	oldQuotaPerUnit := common.QuotaPerUnit
	t.Cleanup(func() {
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
		common.QuotaPerUnit = oldQuotaPerUnit
	})

	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
	common.QuotaPerUnit = 500000
	setting.RivoUnitPrice = 25000
	setting.RivoMinTopUp = 20
	setting.RivoMinAmountVND = 500000
	setting.RivoMaxAmountVND = 5000000

	var capturedCreate map[string]any
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.NoError(t, common.DecodeJson(r.Body, &capturedCreate))
		tradeNo, _ := capturedCreate["tradeNo"].(string)
		fields := map[string]string{
			"mchId":      setting.RivoMerchantId,
			"tradeNo":    tradeNo,
			"outTradeNo": "RIVO_TOK_001",
			"amount":     "500000.00",
			"payStatus":  "0",
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(
			`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","outTradeNo":"RIVO_TOK_001","amount":500000.00,"payStatus":0,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, sig,
		)))
	}))
	defer upstream.Close()

	newRivoClientForSandbox = func(bool) (*service.RivoClient, error) {
		return &service.RivoClient{
			BaseURL:    upstream.URL,
			MerchantID: setting.RivoMerchantId,
			SecretKey:  setting.RivoSecretKey,
			HTTPClient: upstream.Client(),
		}, nil
	}

	engine := gin.New()
	engine.GET("/api/user/topup/info", GetTopUpInfo)
	engine.POST("/api/user/rivo/amount", func(c *gin.Context) {
		c.Set("id", user.Id)
		RequestRivoAmount(c)
	})
	engine.POST("/api/user/rivo/pay", func(c *gin.Context) {
		c.Set("id", user.Id)
		RequestRivoPay(c)
	})

	// 1. GetTopUpInfo scales rivo_min_topup and rivo_max_topup into tokens.
	infoRec := httptest.NewRecorder()
	engine.ServeHTTP(infoRec, httptest.NewRequest(http.MethodGet, "/api/user/topup/info", nil))
	require.Equal(t, http.StatusOK, infoRec.Code)
	var infoResp struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(infoRec.Body.Bytes(), &infoResp))
	assert.Equal(t, float64(10000000), infoResp.Data["rivo_min_topup"])  // 20 * 500000
	assert.Equal(t, float64(100000000), infoResp.Data["rivo_max_topup"]) // 200 * 500000

	// 2. Non-multiple of QuotaPerUnit (e.g. 20.8 units = 10,400,000 tokens) is rejected.
	fracRec := httptest.NewRecorder()
	fracReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/amount", strings.NewReader(`{"amount":10400000}`))
	fracReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(fracRec, fracReq)
	var amtResp struct {
		Message string `json:"message"`
		Data    string `json:"data"`
	}
	require.NoError(t, common.Unmarshal(fracRec.Body.Bytes(), &amtResp))
	assert.Equal(t, "error", amtResp.Message)

	// 3. Exact multiple (20 units = 10,000,000 tokens) quotes 500,000 VND and stores Amount=20.
	okRec := httptest.NewRecorder()
	okReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/amount", strings.NewReader(`{"amount":10000000}`))
	okReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(okRec, okReq)
	require.NoError(t, common.Unmarshal(okRec.Body.Bytes(), &amtResp))
	assert.Equal(t, "success", amtResp.Message)
	assert.Equal(t, "500000", amtResp.Data)

	payRec := httptest.NewRecorder()
	payReq := httptest.NewRequest(http.MethodPost, "/api/user/rivo/pay", strings.NewReader(`{"amount":10000000}`))
	payReq.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(payRec, payReq)
	var payResp struct {
		Message string         `json:"message"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(payRec.Body.Bytes(), &payResp))
	require.Equal(t, "success", payResp.Message)
	tradeNo, _ := payResp.Data["trade_no"].(string)
	savedOrder := model.GetTopUpByTradeNo(tradeNo)
	require.NotNil(t, savedOrder)
	assert.Equal(t, int64(20), savedOrder.Amount)
	assert.Equal(t, float64(500000), savedOrder.Money)

	alreadyDone, err := model.RechargeRivo(tradeNo, "", model.PartnerPayment{Amount: "500000", Currency: "VND", Sandbox: true})
	require.NoError(t, err)
	assert.False(t, alreadyDone)
	var u model.User
	require.NoError(t, db.First(&u, user.Id).Error)
	assert.Equal(t, 10000000, u.Quota)
}

func TestRivoSandboxIsolationAndOptionSafety(t *testing.T) {
	_, user := setupRivoTestEnv(t)

	// 1. NewRivoClientForSandbox routes sandbox vs production base URLs independently of global setting.
	setting.RivoSandbox = false
	sandboxClient, err := service.NewRivoClientForSandbox(true)
	require.NoError(t, err)
	assert.Equal(t, service.RivoSandboxBaseURL, sandboxClient.BaseURL)
	prodClient, err := service.NewRivoClientForSandbox(false)
	require.NoError(t, err)
	assert.Equal(t, service.RivoProductionBaseURL, prodClient.BaseURL)

	// 2. Existing sandbox order queried after global RivoSandbox=false uses sandbox=true client,
	//    and webhook works even when RivoEnabled=false while preserving order.PaidSandbox=true.
	order := &model.TopUp{
		UserId:          user.Id,
		Amount:          20,
		Money:           510000,
		TradeNo:         "RIVO-SANDBOX-ISO-001",
		PaymentMethod:   model.PaymentMethodRivo,
		PaymentProvider: model.PaymentProviderRivo,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
		PaidAmount:      "510000",
		PaidCurrency:    "VND",
		PaidSandbox:     true,
	}
	require.NoError(t, order.Insert())

	var queriedSandbox *bool
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tradeNo := r.URL.Query().Get("tradeNo")
		fields := map[string]string{
			"mchId":     setting.RivoMerchantId,
			"tradeNo":   tradeNo,
			"amount":    "510000.00",
			"currency":  "VND",
			"payStatus": "0",
		}
		sig := service.RivoSignParams(fields, setting.RivoSecretKey)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(
			`{"code":"200","message":"ok","data":{"mchId":"%s","tradeNo":"%s","amount":510000.00,"currency":"VND","payStatus":0,"sign":"%s"}}`,
			setting.RivoMerchantId, tradeNo, sig,
		)))
	}))
	defer upstream.Close()

	newRivoClientForSandbox = func(sandbox bool) (*service.RivoClient, error) {
		queriedSandbox = &sandbox
		return &service.RivoClient{
			BaseURL:    upstream.URL,
			MerchantID: setting.RivoMerchantId,
			SecretKey:  setting.RivoSecretKey,
			HTTPClient: upstream.Client(),
		}, nil
	}

	engine := gin.New()
	engine.GET("/api/user/rivo/order/:trade_no", func(c *gin.Context) {
		c.Set("id", user.Id)
		GetRivoOrder(c)
	})
	engine.POST("/api/rivo/webhook", RivoWebhook)
	engine.PUT("/api/option/", UpdateOption)

	getRec := httptest.NewRecorder()
	engine.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, "/api/user/rivo/order/"+order.TradeNo, nil))
	require.Equal(t, http.StatusOK, getRec.Code)
	require.NotNil(t, queriedSandbox)
	assert.True(t, *queriedSandbox)

	// Toggle RivoEnabled=false and RivoSandbox=false; in-flight webhook still settles with PaidSandbox=true.
	setting.RivoEnabled = false
	setting.RivoSandbox = false
	fields := map[string]string{
		"mchId":     setting.RivoMerchantId,
		"tradeNo":   order.TradeNo,
		"amount":    "510000.00",
		"pidAmount": "510000.00",
		"currency":  "VND",
		"payStatus": "1",
	}
	sig := service.RivoSignParams(fields, setting.RivoSecretKey)
	whBody := []byte(fmt.Sprintf(
		`{"mchId":"%s","tradeNo":"%s","amount":510000.00,"pidAmount":510000.00,"currency":"VND","payStatus":1,"sign":"%s"}`,
		setting.RivoMerchantId, order.TradeNo, sig,
	))
	whRec := httptest.NewRecorder()
	engine.ServeHTTP(whRec, httptest.NewRequest(http.MethodPost, "/api/rivo/webhook", bytes.NewReader(whBody)))
	require.Equal(t, http.StatusOK, whRec.Code)
	assert.Equal(t, "ok", whRec.Body.String())
	settled := model.GetTopUpByTradeNo(order.TradeNo)
	require.NotNil(t, settled)
	assert.Equal(t, common.TopUpStatusSuccess, settled.Status)
	assert.True(t, settled.PaidSandbox)

	// 3. Option validation: RivoCurrency only accepts VND (case-insensitive normalized to "VND"),
	//    RivoSecretKey rejects empty overwrite.
	putOption := func(key, value string) bool {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/option/", strings.NewReader(fmt.Sprintf(`{"key":%q,"value":%q}`, key, value)))
		req.Header.Set("Content-Type", "application/json")
		engine.ServeHTTP(rec, req)
		var resp struct {
			Success bool `json:"success"`
		}
		require.NoError(t, common.Unmarshal(rec.Body.Bytes(), &resp))
		return resp.Success
	}

	assert.False(t, putOption("RivoCurrency", "USD"))
	assert.True(t, putOption("RivoCurrency", "vnd"))
	assert.Equal(t, "VND", setting.RivoCurrency)

	assert.False(t, putOption("RivoSecretKey", ""))
	assert.False(t, putOption("RivoSecretKey", "   "))
	assert.Equal(t, "rivo-test-secret-key", setting.RivoSecretKey)
}
