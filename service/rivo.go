package service

import (
	"bytes"
	"context"
	"crypto/sha512"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting"
	"github.com/thanhpk/randstr"
)

const (
	RivoSandboxBaseURL    = "https://api.toprivo.com"
	RivoProductionBaseURL = "https://api.rivoglobal.io"

	RivoSignTypeSHA512     = "SHA512"
	RivoPaymentMethodVietQ = "01"
	RivoCreateVersion      = "1.4"
	RivoQueryVersion       = "1.2"

	RivoPayStatusPending = 0
	RivoPayStatusSuccess = 1
	RivoPayStatusFailed  = 2
)

type RivoClient struct {
	BaseURL    string
	MerchantID string
	SecretKey  string
	HTTPClient *http.Client
}

func NewRivoClientForSandbox(sandbox bool) (*RivoClient, error) {
	merchantID := strings.TrimSpace(setting.RivoMerchantId)
	secretKey := strings.TrimSpace(setting.RivoSecretKey)
	if merchantID == "" || secretKey == "" {
		return nil, errors.New("rivo merchant credentials are not configured")
	}
	baseURL := RivoProductionBaseURL
	if sandbox {
		baseURL = RivoSandboxBaseURL
	}
	return &RivoClient{
		BaseURL:    baseURL,
		MerchantID: merchantID,
		SecretKey:  secretKey,
		HTTPClient: &http.Client{Timeout: 15 * time.Second},
	}, nil
}

func NewRivoClient() (*RivoClient, error) {
	return NewRivoClientForSandbox(setting.RivoSandbox)
}

func (c *RivoClient) httpClient() *http.Client {
	if c.HTTPClient != nil {
		return c.HTTPClient
	}
	return &http.Client{Timeout: 15 * time.Second}
}

// RivoSignParams builds the canonical SHA-512 signature string:
// exclude "sign" and empty/whitespace-only values, sort full field names in
// ascending ASCII order, join as k1=v1&k2=v2...&key=<secretKey>, then SHA-512 lowercase hex.
func RivoSignParams(params map[string]string, secretKey string) string {
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if k == "sign" || strings.TrimSpace(v) == "" {
			continue
		}
		keys = append(keys, k)
	}
	slices.Sort(keys)

	var sb strings.Builder
	for i, k := range keys {
		if i > 0 {
			sb.WriteByte('&')
		}
		sb.WriteString(k)
		sb.WriteByte('=')
		sb.WriteString(params[k])
	}
	if len(keys) > 0 {
		sb.WriteByte('&')
	}
	sb.WriteString("key=")
	sb.WriteString(secretKey)

	sum := sha512.Sum512([]byte(sb.String()))
	return hex.EncodeToString(sum[:])
}

// RivoExtractRawJSONFields extracts top-level JSON fields as strings while
// preserving raw numeric literals (such as trailing zeros like 100000.00).
// Missing, null, and empty/whitespace-only fields are omitted.
func RivoExtractRawJSONFields(rawJSON []byte) (map[string]string, error) {
	var rawMap map[string]common.RawMessage
	if err := common.Unmarshal(rawJSON, &rawMap); err != nil {
		return nil, fmt.Errorf("failed to parse rivo JSON object: %w", err)
	}
	fields := make(map[string]string, len(rawMap))
	for k, raw := range rawMap {
		trimmed := bytes.TrimSpace(raw)
		if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
			continue
		}
		var val string
		if trimmed[0] == '"' {
			if err := common.Unmarshal(trimmed, &val); err != nil {
				return nil, fmt.Errorf("failed to decode rivo string field %q: %w", k, err)
			}
		} else {
			val = string(trimmed)
		}
		if strings.TrimSpace(val) == "" {
			continue
		}
		fields[k] = val
	}
	return fields, nil
}

// RivoVerifyRawJSON verifies the SHA-512 signature directly against the raw JSON
// fields without round-tripping through structs or float64.
func RivoVerifyRawJSON(rawJSON []byte, secretKey string) (map[string]string, error) {
	fields, err := RivoExtractRawJSONFields(rawJSON)
	if err != nil {
		return nil, err
	}
	gotSign := strings.ToLower(strings.TrimSpace(fields["sign"]))
	if gotSign == "" {
		return nil, errors.New("missing rivo signature")
	}
	expectedSign := RivoSignParams(fields, secretKey)
	if subtle.ConstantTimeCompare([]byte(gotSign), []byte(expectedSign)) != 1 {
		return nil, errors.New("invalid rivo signature")
	}
	return fields, nil
}

type RivoCreateOrderRequest struct {
	TradeNo   string
	Amount    int64
	Currency  string
	ClientIP  string
	Name      string
	Phone     string
	Email     string
	City      string
	Address   string
	NotifyURL string
	ReturnURL string
	Subject   string
}

type RivoCreateOrderResponse struct {
	MchID         string
	TradeNo       string
	OutTradeNo    string
	Amount        string
	OrderDate     string
	CashierURL    string
	QRCode        string
	BankAccountNo string
	BankName      string
	AccountName   string
	PayStatus     int
}

type RivoQueryOrderResponse struct {
	MchID      string
	TradeNo    string
	OutTradeNo string
	Amount     string
	PidAmount  string
	Currency   string
	PayStatus  int
	PayTime    string
}

type RivoWebhookEvent struct {
	MchID         string
	TradeNo       string
	OutTradeNo    string
	Amount        string
	PidAmount     string
	Currency      string
	OrderDate     string
	PayTime       string
	PayStatus     int
	PayerName     string
	PayerAccount  string
	PayerBankCode string
}

type rivoAPIEnvelope struct {
	Code    common.RawMessage `json:"code"`
	Message string            `json:"message"`
	Msg     string            `json:"msg"`
	Data    common.RawMessage `json:"data"`
}

func (e *rivoAPIEnvelope) codeString() string {
	return strings.TrimSpace(common.JsonRawMessageToString(e.Code))
}

func (e *rivoAPIEnvelope) errorMessage() string {
	if msg := strings.TrimSpace(e.Message); msg != "" {
		return msg
	}
	return strings.TrimSpace(e.Msg)
}

func parseRivoPayStatus(raw string) (int, error) {
	status, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil {
		return 0, fmt.Errorf("invalid rivo payStatus %q: %w", raw, err)
	}
	return status, nil
}

func (c *RivoClient) CreateOrder(ctx context.Context, req *RivoCreateOrderRequest) (*RivoCreateOrderResponse, error) {
	if req == nil {
		return nil, errors.New("rivo create order request is nil")
	}
	minAmountVND := setting.GetRivoMinAmountVND()
	maxAmountVND := setting.GetRivoMaxAmountVND()
	if req.Amount < minAmountVND || req.Amount > maxAmountVND {
		return nil, fmt.Errorf("rivo amount %d out of range [%d, %d]", req.Amount, minAmountVND, maxAmountVND)
	}
	currency := strings.TrimSpace(req.Currency)
	if currency == "" {
		currency = "VND"
	}
	nowMs := time.Now().UnixMilli()
	nonce := randstr.String(16)

	signParams := map[string]string{
		"mchId":         c.MerchantID,
		"tradeNo":       req.TradeNo,
		"amount":        strconv.FormatInt(req.Amount, 10),
		"currency":      currency,
		"paymentMethod": RivoPaymentMethodVietQ,
		"orderDate":     strconv.FormatInt(nowMs, 10),
		"clientIp":      req.ClientIP,
		"name":          req.Name,
		"phone":         req.Phone,
		"email":         req.Email,
		"city":          req.City,
		"address":       req.Address,
		"notifyUrl":     req.NotifyURL,
		"signType":      RivoSignTypeSHA512,
		"version":       RivoCreateVersion,
		"timestamp":     strconv.FormatInt(nowMs, 10),
		"nonce":         nonce,
	}
	payload := map[string]any{
		"mchId":         c.MerchantID,
		"tradeNo":       req.TradeNo,
		"amount":        req.Amount,
		"currency":      currency,
		"paymentMethod": RivoPaymentMethodVietQ,
		"orderDate":     nowMs,
		"clientIp":      req.ClientIP,
		"name":          req.Name,
		"phone":         req.Phone,
		"email":         req.Email,
		"city":          req.City,
		"address":       req.Address,
		"notifyUrl":     req.NotifyURL,
		"signType":      RivoSignTypeSHA512,
		"version":       RivoCreateVersion,
		"timestamp":     nowMs,
		"nonce":         nonce,
	}
	if returnURL := strings.TrimSpace(req.ReturnURL); returnURL != "" {
		signParams["returnUrl"] = returnURL
		payload["returnUrl"] = returnURL
	}
	if subject := strings.TrimSpace(req.Subject); subject != "" {
		signParams["subject"] = subject
		payload["subject"] = subject
	}
	payload["sign"] = RivoSignParams(signParams, c.SecretKey)

	bodyBytes, err := common.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal rivo create order request: %w", err)
	}

	endpoint := strings.TrimRight(c.BaseURL, "/") + "/gateway/pay/first/order/create"
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, fmt.Errorf("failed to build rivo create order request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json; charset=UTF-8")

	resp, err := c.httpClient().Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("rivo create order request failed: %w", err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("failed to read rivo create order response: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("rivo create order unexpected status %d: %s", resp.StatusCode, string(respBytes))
	}

	var envelope rivoAPIEnvelope
	if err := common.Unmarshal(respBytes, &envelope); err != nil {
		return nil, fmt.Errorf("failed to decode rivo create order response: %w", err)
	}
	if envelope.codeString() != "200" {
		return nil, fmt.Errorf("rivo create order rejected code=%s message=%s", envelope.codeString(), envelope.errorMessage())
	}

	fields, err := RivoVerifyRawJSON(envelope.Data, c.SecretKey)
	if err != nil {
		return nil, fmt.Errorf("rivo create order response signature verification failed: %w", err)
	}
	if fields["mchId"] != "" && fields["mchId"] != c.MerchantID {
		return nil, errors.New("rivo create order response mchId mismatch")
	}
	if fields["tradeNo"] != "" && fields["tradeNo"] != req.TradeNo {
		return nil, errors.New("rivo create order response tradeNo mismatch")
	}

	payStatus := RivoPayStatusPending
	if rawStatus := fields["payStatus"]; rawStatus != "" {
		payStatus, err = parseRivoPayStatus(rawStatus)
		if err != nil {
			return nil, err
		}
	}

	return &RivoCreateOrderResponse{
		MchID:         fields["mchId"],
		TradeNo:       fields["tradeNo"],
		OutTradeNo:    fields["outTradeNo"],
		Amount:        fields["amount"],
		OrderDate:     fields["orderDate"],
		CashierURL:    fields["cashierUrl"],
		QRCode:        fields["qrcode"],
		BankAccountNo: fields["bankAccountNo"],
		BankName:      fields["bankName"],
		AccountName:   fields["accountName"],
		PayStatus:     payStatus,
	}, nil
}

func (c *RivoClient) QueryOrder(ctx context.Context, tradeNo string) (*RivoQueryOrderResponse, error) {
	if strings.TrimSpace(tradeNo) == "" {
		return nil, errors.New("rivo tradeNo is required")
	}
	nowMs := strconv.FormatInt(time.Now().UnixMilli(), 10)
	nonce := randstr.String(16)

	params := map[string]string{
		"mchId":     c.MerchantID,
		"tradeNo":   tradeNo,
		"version":   RivoQueryVersion,
		"timestamp": nowMs,
		"nonce":     nonce,
	}
	sign := RivoSignParams(params, c.SecretKey)

	query := url.Values{}
	for k, v := range params {
		query.Set(k, v)
	}
	query.Set("sign", sign)

	endpoint := strings.TrimRight(c.BaseURL, "/") + "/gateway/pay/first/order/query?" + query.Encode()
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to build rivo query order request: %w", err)
	}

	resp, err := c.httpClient().Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("rivo query order request failed: %w", err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("failed to read rivo query order response: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("rivo query order unexpected status %d: %s", resp.StatusCode, string(respBytes))
	}

	var envelope rivoAPIEnvelope
	if err := common.Unmarshal(respBytes, &envelope); err != nil {
		return nil, fmt.Errorf("failed to decode rivo query order response: %w", err)
	}
	if envelope.codeString() != "200" {
		return nil, fmt.Errorf("rivo query order rejected code=%s message=%s", envelope.codeString(), envelope.errorMessage())
	}

	fields, err := RivoVerifyRawJSON(envelope.Data, c.SecretKey)
	if err != nil {
		return nil, fmt.Errorf("rivo query order response signature verification failed: %w", err)
	}
	if fields["mchId"] != "" && fields["mchId"] != c.MerchantID {
		return nil, errors.New("rivo query order response mchId mismatch")
	}
	if fields["tradeNo"] != "" && fields["tradeNo"] != tradeNo {
		return nil, errors.New("rivo query order response tradeNo mismatch")
	}

	payStatus, err := parseRivoPayStatus(fields["payStatus"])
	if err != nil {
		return nil, err
	}

	return &RivoQueryOrderResponse{
		MchID:      fields["mchId"],
		TradeNo:    fields["tradeNo"],
		OutTradeNo: fields["outTradeNo"],
		Amount:     fields["amount"],
		PidAmount:  fields["pidAmount"],
		Currency:   fields["currency"],
		PayStatus:  payStatus,
		PayTime:    fields["payTime"],
	}, nil
}

// ParseAndVerifyRivoWebhook verifies the SHA-512 signature over the raw webhook
// JSON body and returns the parsed event.
func ParseAndVerifyRivoWebhook(rawBody []byte, secretKey string) (*RivoWebhookEvent, error) {
	fields, err := RivoVerifyRawJSON(rawBody, secretKey)
	if err != nil {
		return nil, err
	}
	payStatus, err := parseRivoPayStatus(fields["payStatus"])
	if err != nil {
		return nil, err
	}
	return &RivoWebhookEvent{
		MchID:         fields["mchId"],
		TradeNo:       fields["tradeNo"],
		OutTradeNo:    fields["outTradeNo"],
		Amount:        fields["amount"],
		PidAmount:     fields["pidAmount"],
		Currency:      fields["currency"],
		OrderDate:     fields["orderDate"],
		PayTime:       fields["payTime"],
		PayStatus:     payStatus,
		PayerName:     fields["payername"],
		PayerAccount:  fields["payeraccount"],
		PayerBankCode: fields["payerbankcode"],
	}, nil
}
