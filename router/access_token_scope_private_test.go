package router

func init() {
	accessTokenExemptRoutes = append(accessTokenExemptRoutes,
		"POST /api/alipay/notify",
		"POST /api/rivo/webhook",
	)
}
