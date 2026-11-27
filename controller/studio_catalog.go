package controller

import (
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/studio"
	"github.com/gin-gonic/gin"
)

// StudioCatalogAuth authenticates GET /api/studio/v1/catalog with either a
// relay API token (via TokenAuthReadOnly, with or without sk- prefix) or
// dashboard session / JWT / PAT authentication (via UserAuth).
func StudioCatalogAuth() gin.HandlerFunc {
	tokenAuth := middleware.TokenAuthReadOnly()
	userAuth := middleware.UserAuth()
	return func(c *gin.Context) {
		if isStudioAPITokenRequest(c) {
			tokenAuth(c)
			return
		}
		userAuth(c)
	}
}

func isStudioAPITokenRequest(c *gin.Context) bool {
	trimmed := strings.TrimSpace(c.GetHeader("Authorization"))
	if len(trimmed) < 7 || !strings.EqualFold(trimmed[:7], "Bearer ") {
		return false
	}
	credential := strings.TrimSpace(trimmed[7:])
	if credential == "" {
		return false
	}
	if _, internal, _ := service.ParseDashboardAccessToken(credential); internal {
		return false
	}
	if strings.HasPrefix(credential, "sk-") {
		return true
	}
	// Dashboard PATs require New-Api-User / Rix-Api-User; opaque Bearer
	// credentials without that header are relay API keys (including non-sk- lease keys).
	return strings.TrimSpace(c.GetHeader("New-Api-User")) == "" &&
		strings.TrimSpace(c.GetHeader("Rix-Api-User")) == ""
}

// GetStudioCatalog serves the user- or token-scoped Studio model catalog with ETag support.
func GetStudioCatalog(c *gin.Context) {
	userID := c.GetInt("id")
	if userID <= 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
		return
	}
	user, err := model.GetUserCache(userID)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
		return
	}

	var opts studio.StudioCatalogOptions
	if tokenKey := strings.TrimSpace(c.GetString("token_key")); tokenKey != "" {
		token, err := model.GetTokenByKey(tokenKey, false)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
			return
		}
		opts = resolveStudioTokenCatalogOptions(user.Group, token)
	}

	catalog, err := studio.BuildStudioCatalogWithOptions(c.Request.Context(), user.Group, jsplugin.DefaultRegistry, opts)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "catalog unavailable"})
		return
	}
	etag := studio.StudioCatalogETag(catalog.CatalogVersion)
	c.Header("ETag", etag)
	c.Header("Cache-Control", "private, no-cache")
	if studio.MatchesIfNoneMatch(c.GetHeader("If-None-Match"), etag) {
		c.Status(http.StatusNotModified)
		return
	}
	c.JSON(http.StatusOK, catalog)
}

func resolveStudioTokenCatalogOptions(userGroup string, token *model.Token) studio.StudioCatalogOptions {
	opts := studio.StudioCatalogOptions{
		ExplicitGroups: true,
	}
	switch tokenGroup := strings.TrimSpace(token.Group); tokenGroup {
	case "":
		opts.Groups = []string{userGroup}
	case "auto":
		autoGroups, err := token.GetAutoGroups()
		if err == nil && autoGroups != nil {
			opts.Groups = service.FilterUserTokenAutoGroups(userGroup, autoGroups)
		} else {
			opts.Groups = service.GetUserAutoGroup(userGroup)
		}
	default:
		opts.Groups = []string{tokenGroup}
	}
	if token.IsModelLimitsEnabled() {
		opts.ModelLimitsEnabled = true
		opts.ModelLimits = token.GetModelLimitsMap()
	}
	return opts
}
