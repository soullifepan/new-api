package router

import (
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"

	"github.com/gin-gonic/gin"
)

func registerPrivateRoutes(apiRouter *gin.RouterGroup, anonymousRequestBodyLimit gin.HandlerFunc) {
	studioRoute := apiRouter.Group("/studio/v1")
	{
		partnerRoute := studioRoute.Group("/partner", middleware.UserAuth(), middleware.DisableCache())
		partnerRoute.GET("/access", controller.GetPartnerAccess)
		partnerRoute.GET("", controller.RequirePartnerAccess, controller.GetPartnerOverview)
		partnerRoute.POST("/application", middleware.UserCriticalRateLimit("partner-application"), controller.SubmitPartnerApplication)
		partnerRoute.GET("/invitees", controller.RequirePartnerAccess, controller.ListPartnerInvitees)
		partnerRoute.GET("/commissions", controller.RequirePartnerAccess, controller.ListPartnerCommissions)
		partnerRoute.GET("/payouts", controller.RequirePartnerAccess, controller.ListPartnerPayouts)
		partnerRoute.POST("/payouts", controller.RequirePartnerAccess, middleware.UserCriticalRateLimit("partner-payout"), controller.CreatePartnerPayout)

		partnerAdmin := studioRoute.Group("/admin/partners", middleware.AdminAuth(), middleware.DisableCache())
		partnerAdmin.GET("", controller.ListPartners)
		partnerAdmin.POST("", controller.GrantPartner)
		partnerAdmin.GET("/config", controller.GetPartnerConfig)
		partnerAdmin.PUT("/config", controller.UpdatePartnerConfig)
		partnerAdmin.GET("/commissions", controller.ListAdminPartnerCommissions)
		partnerAdmin.GET("/payouts", controller.ListAdminPartnerPayouts)
		partnerAdmin.PUT("/payouts/:id", controller.ReviewPartnerPayout)
		partnerAdmin.PUT("/:id", controller.ReviewPartner)
		partnerAdmin.PUT("/:id/commission", controller.UpdatePartnerCommission)

		studioRoute.GET("/storage/sts", middleware.UserAuth(), middleware.DisableCache(), middleware.UserPollingRateLimit("storage-sts"), controller.GetStudioStorageSTS)
		studioRoute.POST("/client-logs", middleware.UserAuth(), middleware.UserClientLogRateLimit(), controller.ReportStudioClientLog)
		studioRoute.GET("/wallet", middleware.UserAuth(), middleware.DisableCache(), controller.GetWalletTransferSummary)
		studioRoute.GET("/invitations", middleware.UserAuth(), middleware.DisableCache(), controller.GetStudioInvitedUsers)
		studioRoute.GET("/wallet/transfers", middleware.UserAuth(), middleware.DisableCache(), controller.GetWalletTransfers)
		studioRoute.POST("/wallet/transfers", middleware.UserAuth(), middleware.DisableCache(), middleware.UserCriticalRateLimit("wallet-transfer"), controller.TransferWalletBalance)
		studioRoute.POST("/admin/wallet/transfers", middleware.AdminAuth(), middleware.DisableCache(), middleware.UserCriticalRateLimit("admin-wallet-transfer"), controller.AdminTransferWalletBalance)
		studioRoute.GET("/models", controller.GetStudioModels)
		studioRoute.GET("/catalog", controller.StudioCatalogAuth(), controller.GetStudioCatalog)
		studioRoute.POST("/admin/assets", middleware.AdminAuth(), controller.UploadStudioAsset)
		studioRoute.GET("/admin/models", middleware.AdminAuth(), controller.GetStudioAdminModels)
		studioRoute.POST("/admin/models", middleware.AdminAuth(), controller.CreateStudioModel)
		studioRoute.PUT("/admin/models/:id", middleware.AdminAuth(), controller.UpdateStudioModel)
		studioRoute.DELETE("/admin/models/:id", middleware.AdminAuth(), controller.DeleteStudioModel)
	}

	apiRouter.POST("/alipay/notify", anonymousRequestBodyLimit, controller.AlipayNativeNotify)
	apiRouter.POST("/rivo/webhook", anonymousRequestBodyLimit, controller.RivoWebhook)

	privateSelfRoute := apiRouter.Group("/user")
	privateSelfRoute.Use(middleware.DisableCache(), middleware.UserAuth())
	{
		privateSelfRoute.POST("/alipay/amount", middleware.UserCriticalRateLimit("alipay-native-amount"), controller.RequestAlipayNativeAmount)
		privateSelfRoute.POST("/alipay/pay", middleware.UserCriticalRateLimit("alipay-native-pay"), controller.RequestAlipayNativePay)
		privateSelfRoute.GET("/alipay/order/:trade_no", middleware.UserPollingRateLimit("alipay-native-order"), controller.GetAlipayNativeOrder)
		privateSelfRoute.POST("/rivo/amount", middleware.UserCriticalRateLimit("rivo-amount"), controller.RequestRivoAmount)
		privateSelfRoute.POST("/rivo/pay", middleware.UserCriticalRateLimit("rivo-pay"), controller.RequestRivoPay)
		privateSelfRoute.GET("/rivo/order/:trade_no", middleware.UserPollingRateLimit("rivo-order"), controller.GetRivoOrder)
	}

	privateOptionRoute := apiRouter.Group("/option")
	privateOptionRoute.Use(middleware.RootAuth())
	{
		privateOptionRoute.GET("/alipay-native/config", controller.GetAlipayNativeConfig)
		privateOptionRoute.POST("/alipay-native/config", controller.UpdateAlipayNativeConfig)
	}
}
