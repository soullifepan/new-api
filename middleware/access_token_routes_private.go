package middleware

import "maps"

var privateAccessTokenRouteRules = map[string]accessTokenRouteRule{
	// router/api_router_private.go: /api/studio/v1
	"GET /api/studio/v1/models":                        accessTokenAnyRule,
	"GET /api/studio/v1/catalog":                       accessTokenAnyRule,
	"GET /api/studio/v1/storage/sts":                   accessTokenScopeRule("storage:read"),
	"POST /api/studio/v1/client-logs":                  accessTokenScopeRule("storage:read"),
	"GET /api/studio/v1/wallet":                        accessTokenScopeRule("wallet:read"),
	"GET /api/studio/v1/invitations":                   accessTokenScopeRule("wallet:read"),
	"GET /api/studio/v1/wallet/transfers":              accessTokenScopeRule("wallet:read"),
	"POST /api/studio/v1/wallet/transfers":             accessTokenScopeRule("wallet:write"),
	"POST /api/studio/v1/admin/wallet/transfers":       accessTokenScopeRule("billing:write"),
	"GET /api/studio/v1/partner/access":                accessTokenScopeRule("partner:read"),
	"GET /api/studio/v1/partner":                       accessTokenScopeRule("partner:read"),
	"POST /api/studio/v1/partner/application":          accessTokenScopeRule("partner:write"),
	"GET /api/studio/v1/partner/invitees":              accessTokenScopeRule("partner:read"),
	"GET /api/studio/v1/partner/commissions":           accessTokenScopeRule("partner:read"),
	"GET /api/studio/v1/partner/payouts":               accessTokenScopeRule("partner:read"),
	"POST /api/studio/v1/partner/payouts":              accessTokenScopeRule("partner:write"),
	"GET /api/studio/v1/admin/partners":                accessTokenScopeRule("billing:read"),
	"POST /api/studio/v1/admin/partners":               accessTokenScopeRule("billing:write"),
	"GET /api/studio/v1/admin/partners/config":         accessTokenScopeRule("billing:read"),
	"PUT /api/studio/v1/admin/partners/config":         accessTokenScopeRule("billing:write"),
	"GET /api/studio/v1/admin/partners/commissions":    accessTokenScopeRule("billing:read"),
	"GET /api/studio/v1/admin/partners/payouts":        accessTokenScopeRule("billing:read"),
	"PUT /api/studio/v1/admin/partners/payouts/:id":    accessTokenScopeRule("billing:write"),
	"PUT /api/studio/v1/admin/partners/:id":            accessTokenScopeRule("billing:write"),
	"PUT /api/studio/v1/admin/partners/:id/commission": accessTokenScopeRule("billing:write"),
	"POST /api/studio/v1/admin/assets":                 accessTokenScopeRule("model:write"),
	"GET /api/studio/v1/admin/models":                  accessTokenScopeRule("model:read"),
	"POST /api/studio/v1/admin/models":                 accessTokenScopeRule("model:write"),
	"PUT /api/studio/v1/admin/models/:id":              accessTokenScopeRule("model:write"),
	"DELETE /api/studio/v1/admin/models/:id":           accessTokenScopeRule("model:write"),

	// router/api_router_private.go: /api/user (alipay & rivo)
	"POST /api/user/alipay/amount":         accessTokenScopeRule("wallet:read"),
	"POST /api/user/alipay/pay":            accessTokenScopeRule("wallet:write"),
	"GET /api/user/alipay/order/:trade_no": accessTokenScopeRule("wallet:read"),
	"POST /api/user/rivo/amount":           accessTokenScopeRule("wallet:read"),
	"POST /api/user/rivo/pay":              accessTokenScopeRule("wallet:write"),
	"GET /api/user/rivo/order/:trade_no":   accessTokenScopeRule("wallet:read"),

	// router/api_router_private.go: /api/option (alipay-native)
	"GET /api/option/alipay-native/config":  accessTokenScopeRule("option:read"),
	"POST /api/option/alipay-native/config": accessTokenScopeRule("option:write"),
}

func init() {
	maps.Copy(accessTokenRouteRules, privateAccessTokenRouteRules)
}
