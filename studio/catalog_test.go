package studio_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/plugins"
	"github.com/QuantumNous/new-api/router"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/studio"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupStudioCatalogDB(t *testing.T) *gorm.DB {
	t.Helper()
	previousDB, previousLogDB, previousRedis := model.DB, model.LOG_DB, common.RedisEnabled
	originalIsMasterNode := common.IsMasterNode
	originalSQLitePath := common.SQLitePath
	originalMainDBType := common.MainDatabaseType()
	originalLogDBType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	// Run model.InitDB once against an in-memory SQLite DSN so model's internal
	// column quoting (commonGroupCol, commonKeyCol) is initialized for SQLite.
	common.IsMasterNode = false
	common.SQLitePath = fmt.Sprintf("file:%s_init?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	require.NoError(t, os.Unsetenv("SQL_DSN"))
	require.NoError(t, model.InitDB())
	if model.DB != nil {
		if initSQLDB, err := model.DB.DB(); err == nil {
			_ = initSQLDB.Close()
		}
	}

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() {
		_ = sqlDB.Close()
		model.DB, model.LOG_DB, common.RedisEnabled = previousDB, previousLogDB, previousRedis
		common.IsMasterNode = originalIsMasterNode
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDBType, originalLogDBType)
		if hadSQLDSN {
			_ = os.Setenv("SQL_DSN", originalSQLDSN)
		} else {
			_ = os.Unsetenv("SQL_DSN")
		}
		model.InvalidatePricingCache()
	})
	require.NoError(t, db.AutoMigrate(
		&model.User{},
		&model.UserSession{},
		&model.Token{},
		&model.AuditLog{},
		&model.Option{},
		&model.Channel{},
		&model.Ability{},
		&model.Model{},
		&model.Vendor{},
		&model.Task{},
	))
	model.DB, model.LOG_DB, common.RedisEnabled = db, db, false
	model.InvalidatePricingCache()
	return db
}

func TestStudioCatalogAggregationPermissionsAndETag(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := setupStudioCatalogDB(t)
	require.NoError(t, model.EnsureLegacyAccessTokenRetireAt(time.Now().Unix()))

	// Create two channels: one visible to "default" group, one restricted to "secret-only" group.
	visibleChannel := model.Channel{
		Name:   "studio-visible",
		Type:   constant.ChannelTypeOpenAI,
		Status: common.ChannelStatusEnabled,
		Key:    "sk-visible",
		Group:  "default",
		Models: "elevenlabs/dubbing,eleven_v4,eleven_v4_turbo,music_v2_5,elevenlabs-sound,gpt-4o-mini",
	}
	secretChannel := model.Channel{
		Name:   "studio-secret",
		Type:   constant.ChannelTypeOpenAI,
		Status: common.ChannelStatusEnabled,
		Key:    "sk-secret",
		Group:  "secret-only",
		Models: "secret-model",
	}
	require.NoError(t, db.Create(&visibleChannel).Error)
	require.NoError(t, db.Create(&secretChannel).Error)

	for _, modelName := range []string{
		"elevenlabs/dubbing",
		"eleven_v4",
		"eleven_v4_turbo",
		"music_v2_5",
		"elevenlabs-sound",
		"gpt-4o-mini",
	} {
		require.NoError(t, db.Create(&model.Ability{
			Group:     "default",
			Model:     modelName,
			ChannelId: visibleChannel.Id,
			Enabled:   true,
		}).Error)
	}
	require.NoError(t, db.Create(&model.Ability{
		Group:     "secret-only",
		Model:     "secret-model",
		ChannelId: secretChannel.Id,
		Enabled:   true,
	}).Error)
	model.InvalidatePricingCache()

	// Verify public pricing contains secret-model, so our test proves catalog does NOT leak it.
	allPricing := model.GetPricing()
	hasSecretPricing := false
	for _, item := range allPricing {
		if item.ModelName == "secret-model" {
			hasSecretPricing = true
			break
		}
	}
	require.True(t, hasSecretPricing, "secret-model must exist in global pricing to test permission isolation")

	// Create an authenticated user in "default" group.
	token := "studio-catalog-user-pat"
	user := model.User{
		Username:    "catalog-user",
		Password:    "placeholder",
		Role:        common.RoleCommonUser,
		Status:      common.UserStatusEnabled,
		Group:       "default",
		AffCode:     "catalog-aff",
		AccessToken: &token,
		AuthVersion: 1,
	}
	require.NoError(t, db.Create(&user).Error)

	engine := gin.New()
	router.SetApiRouter(engine)

	doRequest := func(ifNoneMatch string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/studio/v1/catalog", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("New-Api-User", fmt.Sprintf("%d", user.Id))
		if ifNoneMatch != "" {
			req.Header.Set("If-None-Match", ifNoneMatch)
		}
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)
		return rec
	}

	// Unauthenticated request is rejected.
	unauthRec := httptest.NewRecorder()
	engine.ServeHTTP(unauthRec, httptest.NewRequest(http.MethodGet, "/api/studio/v1/catalog", nil))
	require.Equal(t, http.StatusUnauthorized, unauthRec.Code)

	// First request returns 200 OK with full catalog and ETag.
	rec := doRequest("")
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
	etag := rec.Header().Get("ETag")
	require.NotEmpty(t, etag)

	var resp studio.StudioCatalogResponse
	require.NoError(t, common.Unmarshal(rec.Body.Bytes(), &resp))
	assert.Equal(t, 1, resp.SchemaVersion)
	assert.NotEmpty(t, resp.CatalogVersion)
	assert.Equal(t, `"`+resp.CatalogVersion+`"`, etag)
	assert.NotEmpty(t, resp.Currency)
	assert.NotEmpty(t, resp.GroupRatio)

	byID := make(map[string]studio.StudioCatalogModel, len(resp.Models))
	for _, m := range resp.Models {
		byID[m.ID] = m
	}

	// Permission isolation: secret-model must NOT be present.
	_, hasSecret := byID["secret-model"]
	assert.False(t, hasSecret, "user in default group must not see secret-only model")

	// 1. JS plugin studioCatalog model: elevenlabs/dubbing
	dubbing, ok := byID["elevenlabs/dubbing"]
	require.True(t, ok, "elevenlabs/dubbing must be aggregated from el-tools studioCatalog")
	assert.Equal(t, "tool", dubbing.Kind)
	assert.Equal(t, "studio_task_v1", dubbing.Protocol)
	assert.Equal(t, "/studio/v1/tasks", dubbing.Endpoint)
	assert.Equal(t, "el-tools", dubbing.PluginKey)
	assert.Equal(t, "elevenlabs", dubbing.BrandID)
	assert.Equal(t, "ElevenLabs", dubbing.BrandName)
	assert.Equal(t, []string{"dubbing"}, dubbing.Capabilities)
	assert.NotNil(t, dubbing.CanvasSlots)
	assert.Contains(t, dubbing.Billing.UsageSchema, "upstream_usd")
	assert.Contains(t, dubbing.Billing.BillingUsageSchema, "upstream_usd")
	assert.NotNil(t, dubbing.Billing.BillingPluginVariants)
	assert.Equal(t, []string{"default"}, dubbing.EnabledGroups)
	assert.NotNil(t, dubbing.SupportedEndpointTypes)
	paramKeys := make([]string, 0, len(dubbing.Parameters))
	for _, p := range dubbing.Parameters {
		paramKeys = append(paramKeys, p.Key)
	}
	assert.Equal(t, []string{"target_language", "source_language", "dubbing_model"}, paramKeys)

	// 2. ElevenLabs Go sync TTS with timestamps: eleven_v4
	ttsV4, ok := byID["eleven_v4"]
	require.True(t, ok)
	assert.Equal(t, "audio", ttsV4.Kind)
	assert.Equal(t, "openai_speech", ttsV4.Protocol)
	assert.Equal(t, "/v1/audio/speech", ttsV4.Endpoint)
	assert.Equal(t, "/v1/audio/speech/with-timestamps", ttsV4.ExtraEndpoints["with_timestamps"])
	assert.Equal(t, "/v1/elevenlabs/voices", ttsV4.VoiceEndpoints["list"])
	assert.Equal(t, "/v1/elevenlabs/voices/{voice_id}/edit", ttsV4.VoiceEndpoints["edit"])
	assert.Equal(t, []string{"default"}, ttsV4.EnabledGroups)
	var responseFormatOpts []any
	for _, p := range ttsV4.Parameters {
		if p.Key == "response_format" {
			responseFormatOpts = p.Options
			break
		}
	}
	assert.Equal(t, []any{"mp3", "wav"}, responseFormatOpts)

	// Verify JSON wire payload carries all /api/pricing billing keys.
	var rawResp map[string]any
	require.NoError(t, common.Unmarshal(rec.Body.Bytes(), &rawResp))
	rawModels, ok := rawResp["models"].([]any)
	require.True(t, ok)
	require.NotEmpty(t, rawModels)
	firstRaw := rawModels[0].(map[string]any)
	assert.Contains(t, firstRaw, "enabled_groups")
	assert.Contains(t, firstRaw, "supported_endpoint_types")
	rawBilling := firstRaw["billing"].(map[string]any)
	for _, key := range []string{
		"mode", "expr", "usage_schema", "examples",
		"quota_type", "model_ratio", "completion_ratio", "model_price",
		"billing_mode", "billing_expr", "billing_usage_schema", "billing_usage_examples", "billing_plugin_variants",
	} {
		assert.Contains(t, rawBilling, key, "billing must contain %s", key)
	}

	// 3. ElevenLabs Go sync TTS without timestamps: eleven_v4_turbo
	ttsTurbo, ok := byID["eleven_v4_turbo"]
	require.True(t, ok)
	assert.Equal(t, "audio", ttsTurbo.Kind)
	assert.Equal(t, "openai_speech", ttsTurbo.Protocol)
	assert.Equal(t, "/v1/audio/speech", ttsTurbo.Endpoint)
	_, turboHasTimestamps := ttsTurbo.ExtraEndpoints["with_timestamps"]
	assert.False(t, turboHasTimestamps, "eleven_v4_turbo must not expose with_timestamps")

	// 4. ElevenLabs Music: music_v2_5
	music, ok := byID["music_v2_5"]
	require.True(t, ok)
	assert.Equal(t, "audio", music.Kind)
	assert.Equal(t, "studio_music_v1", music.Protocol)
	assert.Equal(t, "/v1/music", music.Endpoint)
	require.Len(t, music.Parameters, 2)
	assert.Equal(t, "duration", music.Parameters[0].Key)
	assert.Equal(t, 3.0, *music.Parameters[0].Min)
	assert.Equal(t, 600.0, *music.Parameters[0].Max)
	assert.Equal(t, "force_instrumental", music.Parameters[1].Key)

	// 5. ElevenLabs Sound: elevenlabs-sound
	sound, ok := byID["elevenlabs-sound"]
	require.True(t, ok)
	assert.Equal(t, "audio", sound.Kind)
	assert.Equal(t, "studio_sound_v1", sound.Protocol)
	assert.Equal(t, "/v1/sound-generation", sound.Endpoint)
	require.Len(t, sound.Parameters, 3)
	assert.Equal(t, "duration_seconds", sound.Parameters[0].Key)
	assert.Equal(t, 0.5, *sound.Parameters[0].Min)
	assert.Equal(t, 30.0, *sound.Parameters[0].Max)

	// 6. Minimal fallback model: gpt-4o-mini
	fallback, ok := byID["gpt-4o-mini"]
	require.True(t, ok)
	assert.Equal(t, "gpt-4o-mini", fallback.DisplayName["en-US"])
	assert.Equal(t, "gpt-4o-mini", fallback.DisplayName["zh-CN"])
	assert.NotEmpty(t, fallback.Billing.Mode)

	// ETag 304 checks.
	rec304 := doRequest(etag)
	assert.Equal(t, http.StatusNotModified, rec304.Code)
	assert.Empty(t, rec304.Body.String())
	assert.Equal(t, etag, rec304.Header().Get("ETag"))

	recWeak304 := doRequest("W/" + etag)
	assert.Equal(t, http.StatusNotModified, recWeak304.Code)

	recStale := doRequest(`"g0-stale"`)
	assert.Equal(t, http.StatusOK, recStale.Code)

	// Dual-auth: Bearer sk-... API token with explicit group + model_limits.
	unrestrictedKey := "studioapiunrestrictedkey001"
	limitedKey := "studioapilimitedkey00000002"
	disabledKey := "studioapidisabledkey0000003"
	require.NoError(t, db.Create(&model.Token{
		UserId: user.Id,
		Key:    unrestrictedKey,
		Name:   "studio-unrestricted",
		Status: common.TokenStatusEnabled,
		Group:  "default",
	}).Error)
	require.NoError(t, db.Create(&model.Token{
		UserId:             user.Id,
		Key:                limitedKey,
		Name:               "studio-limited",
		Status:             common.TokenStatusEnabled,
		Group:              "default",
		ModelLimitsEnabled: true,
		ModelLimits:        "elevenlabs/dubbing,eleven_v4",
	}).Error)
	require.NoError(t, db.Create(&model.Token{
		UserId: user.Id,
		Key:    disabledKey,
		Name:   "studio-disabled",
		Status: common.TokenStatusDisabled,
		Group:  "default",
	}).Error)

	doAPITokenRequest := func(apiKey, ifNoneMatch string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/studio/v1/catalog", nil)
		req.Header.Set("Authorization", "Bearer sk-"+apiKey)
		if ifNoneMatch != "" {
			req.Header.Set("If-None-Match", ifNoneMatch)
		}
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)
		return rec
	}

	// Disabled or invalid sk- token is rejected with 401.
	assert.Equal(t, http.StatusUnauthorized, doAPITokenRequest(disabledKey, "").Code)
	assert.Equal(t, http.StatusUnauthorized, doAPITokenRequest("nonexistentkey", "").Code)

	// Unrestricted sk- token sees all default-group models (still NOT secret-model) and supports ETag 304.
	recTokenOK := doAPITokenRequest(unrestrictedKey, "")
	require.Equal(t, http.StatusOK, recTokenOK.Code, recTokenOK.Body.String())
	tokenETag := recTokenOK.Header().Get("ETag")
	require.NotEmpty(t, tokenETag)
	var tokenCatalog studio.StudioCatalogResponse
	require.NoError(t, common.Unmarshal(recTokenOK.Body.Bytes(), &tokenCatalog))
	assert.Len(t, tokenCatalog.Models, 6)
	assert.Equal(t, http.StatusNotModified, doAPITokenRequest(unrestrictedKey, tokenETag).Code)

	// Model-limited sk- token sees ONLY elevenlabs/dubbing and eleven_v4, and has a distinct ETag.
	recLimited := doAPITokenRequest(limitedKey, "")
	require.Equal(t, http.StatusOK, recLimited.Code, recLimited.Body.String())
	limitedETag := recLimited.Header().Get("ETag")
	require.NotEmpty(t, limitedETag)
	assert.NotEqual(t, tokenETag, limitedETag)
	var limitedCatalog studio.StudioCatalogResponse
	require.NoError(t, common.Unmarshal(recLimited.Body.Bytes(), &limitedCatalog))
	limitedIDs := make([]string, 0, len(limitedCatalog.Models))
	for _, m := range limitedCatalog.Models {
		limitedIDs = append(limitedIDs, m.ID)
	}
	assert.ElementsMatch(t, []string{"elevenlabs/dubbing", "eleven_v4"}, limitedIDs)
	assert.Equal(t, http.StatusNotModified, doAPITokenRequest(limitedKey, limitedETag).Code)

	// Non-sk- opaque Bearer API token (e.g. cines relay lease key) without New-Api-User also succeeds via TokenAuthReadOnly.
	reqOpaque := httptest.NewRequest(http.MethodGet, "/api/studio/v1/catalog", nil)
	reqOpaque.Header.Set("Authorization", "Bearer "+unrestrictedKey)
	recOpaque := httptest.NewRecorder()
	engine.ServeHTTP(recOpaque, reqOpaque)
	require.Equal(t, http.StatusOK, recOpaque.Code, recOpaque.Body.String())
	assert.Equal(t, tokenETag, recOpaque.Header().Get("ETag"))
}

func TestMultiPluginSharedStudioTasksRouting(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := setupStudioCatalogDB(t)

	// Load built-in el-tools + a second peer plugin sharing POST/GET /studio/v1/tasks.
	elSource, err := plugins.Source("el-tools")
	require.NoError(t, err)

	peerSource := `
export const meta = {
  apiVersion: 1,
  key: "studio-peer",
  name: "Studio Peer",
  version: "1.0.0",
  author: { name: "Test" },
  models: ["peer/upscale"],
  fetchMode: "per_task",
  routes: [
    { method: "POST", path: "/studio/v1/tasks", type: "submit", models: ["peer/upscale"], decode: "decodeSubmit", render: "renderSubmitted" },
    { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderTask" }
  ]
};
export const studioCatalog = {
  models: [{
    id: "peer/upscale",
    display_name: { "en-US": "Peer Upscale", "zh-CN": "Peer 超分" },
    brand_id: "peer",
    brand_name: "Peer",
    kind: "tool",
    protocol: "studio_task_v1",
    endpoint: "/studio/v1/tasks",
    capabilities: ["upscale"]
  }]
};
export function buildSubmitRequest(ctx) {
  return { url: ctx.baseUrl + "/upscale", method: "POST", body: ctx.requestBody };
}
export function parseSubmitResponse(_ctx, res) {
  return { taskId: res.body.id, taskData: res.body };
}
export function buildQueryRequest(ctx) {
  return { url: ctx.baseUrl + "/upscale/" + ctx.taskId, method: "GET" };
}
export function parseTaskResult(_ctx, body) {
  return { status: body.status || "IN_PROGRESS", progress: "" };
}
export const native = {
  decodeSubmit(ctx) {
    const body = ctx.body.value;
    if (body.model !== "peer/upscale") throw new Error("unexpected peer model");
    return { kind: "submit", model: "peer/upscale", action: "upscale", requestBody: { url: body.inputs.media[0].url } };
  },
  renderSubmitted(_ctx, task) {
    return { task_id: task.task_id || "", status: "SUBMITTED", progress: "", artifacts: [], error: null, routed_by: "studio-peer" };
  },
  renderTask(_ctx, task) {
    return { task_id: task.task_id || "", status: String(task.status || "").toUpperCase(), progress: task.progress || "", artifacts: [], error: null, routed_by: "studio-peer" };
  }
};
`
	registry := jsplugin.NewRegistry()
	_, err = registry.Register(elSource, jsplugin.Options{Key: "el-tools"})
	require.NoError(t, err)
	_, err = registry.Register(peerSource, jsplugin.Options{Key: "studio-peer"})
	require.NoError(t, err)

	generation := registry.Generation()
	require.NotNil(t, generation)

	// Build a Gin router mirroring router/plugin-router.go for all route groups.
	engine := gin.New()
	engine.Use(func(c *gin.Context) {
		c.Set("id", 42)
		c.Next()
	})
	for _, group := range generation.RouteGroups() {
		groupCopy := group
		binding := groupCopy.Bindings[0]
		engine.Handle(groupCopy.Method, groupCopy.GinPath,
			func(c *gin.Context) {
				c.Set(jsplugin.ContextKeyPinnedPlugin, jsplugin.PinnedPlugin{Generation: generation, Plugin: binding.Plugin})
				c.Set(jsplugin.ContextKeyPinnedRoute, jsplugin.PinnedRoute{
					Generation: generation,
					Plugin:     binding.Plugin,
					Route:      binding.Route,
					Candidates: groupCopy.Bindings,
				})
				c.Next()
			},
			middleware.PrepareTaskPluginRoute(),
			func(c *gin.Context) {
				pinned := c.MustGet(jsplugin.ContextKeyPinnedRoute).(jsplugin.PinnedRoute)
				keys := make([]string, 0, len(pinned.Candidates))
				for _, cand := range pinned.Candidates {
					keys = append(keys, cand.Plugin.Meta.Key)
				}
				c.JSON(http.StatusAccepted, gin.H{
					"plugin":     pinned.Plugin.Meta.Key,
					"candidates": keys,
					"model":      c.GetString("resolved_task_model"),
				})
			},
		)
	}

	// 1. Submit routing by model on shared POST /studio/v1/tasks
	elBody := `{"model":"elevenlabs/dubbing","capability":"dubbing","inputs":{"media":[{"url":"https://media.example/clip.mp4","duration_seconds":15}]},"params":{"target_language":"zh"}}`
	recEL := httptest.NewRecorder()
	reqEL := httptest.NewRequest(http.MethodPost, "/studio/v1/tasks", strings.NewReader(elBody))
	reqEL.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(recEL, reqEL)
	require.Equal(t, http.StatusAccepted, recEL.Code, recEL.Body.String())
	assert.JSONEq(t, `{"plugin":"el-tools","candidates":["el-tools"],"model":"elevenlabs/dubbing"}`, recEL.Body.String())

	peerBody := `{"model":"peer/upscale","inputs":{"media":[{"url":"https://media.example/video.mp4"}]}}`
	recPeer := httptest.NewRecorder()
	reqPeer := httptest.NewRequest(http.MethodPost, "/studio/v1/tasks", strings.NewReader(peerBody))
	reqPeer.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(recPeer, reqPeer)
	require.Equal(t, http.StatusAccepted, recPeer.Code, recPeer.Body.String())
	assert.JSONEq(t, `{"plugin":"studio-peer","candidates":["studio-peer"],"model":"peer/upscale"}`, recPeer.Body.String())

	unknownBody := `{"model":"unknown/model"}`
	recUnknown := httptest.NewRecorder()
	reqUnknown := httptest.NewRequest(http.MethodPost, "/studio/v1/tasks", strings.NewReader(unknownBody))
	reqUnknown.Header.Set("Content-Type", "application/json")
	engine.ServeHTTP(recUnknown, reqUnknown)
	assert.Equal(t, http.StatusBadRequest, recUnknown.Code, recUnknown.Body.String())

	// 2. Query routing by task_id on shared GET /studio/v1/tasks/:task_id (zero broadcast!)
	elData, err := common.Marshal(map[string]any{
		"status":          "completed",
		"target_language": "zh",
		"outputs": map[string]any{
			"lossless_audio": "https://storage.example/dub/a.flac?sig=1",
			"subtitles":      "https://storage.example/dub/s.vtt?sig=1",
		},
	})
	require.NoError(t, err)
	require.NoError(t, db.Create(&model.Task{
		TaskID:   "task_el_1",
		UserId:   42,
		Platform: constant.TaskPlatform("el-tools"),
		Status:   model.TaskStatusSuccess,
		Progress: "100%",
		Data:     elData,
	}).Error)
	require.NoError(t, db.Create(&model.Task{
		TaskID:   "task_peer_1",
		UserId:   42,
		Platform: constant.TaskPlatform("studio-peer"),
		Status:   model.TaskStatusInProgress,
		Progress: "40%",
	}).Error)
	require.NoError(t, db.Create(&model.Task{
		TaskID:   "task_other_user",
		UserId:   99,
		Platform: constant.TaskPlatform("el-tools"),
		Status:   model.TaskStatusInProgress,
	}).Error)

	// Query el-tools task -> answered ONLY by el-tools with unified envelope and host-signed artifact URLs.
	audioURL, err := service.BuildTaskArtifactContentURL("task_el_1", "output-0")
	require.NoError(t, err)
	subtitleURL, err := service.BuildTaskArtifactContentURL("task_el_1", "output-1")
	require.NoError(t, err)
	recQueryEL := httptest.NewRecorder()
	engine.ServeHTTP(recQueryEL, httptest.NewRequest(http.MethodGet, "/studio/v1/tasks/task_el_1", nil))
	require.Equal(t, http.StatusOK, recQueryEL.Code, recQueryEL.Body.String())
	assert.JSONEq(t, fmt.Sprintf(`{
		"task_id": "task_el_1",
		"status": "SUCCESS",
		"progress": "100%%",
		"artifacts": [
			{"key": "output-0", "type": "audio", "url": %q, "mime_type": "audio/flac"},
			{"key": "output-1", "type": "file", "url": %q, "mime_type": "text/vtt"}
		],
		"error": null
	}`, audioURL, subtitleURL), recQueryEL.Body.String())

	// Query studio-peer task -> answered ONLY by studio-peer (zero broadcast to el-tools).
	recQueryPeer := httptest.NewRecorder()
	engine.ServeHTTP(recQueryPeer, httptest.NewRequest(http.MethodGet, "/studio/v1/tasks/task_peer_1", nil))
	require.Equal(t, http.StatusOK, recQueryPeer.Code, recQueryPeer.Body.String())
	assert.JSONEq(t, `{
		"task_id": "task_peer_1",
		"status": "IN_PROGRESS",
		"progress": "40%",
		"artifacts": [],
		"error": null,
		"routed_by": "studio-peer"
	}`, recQueryPeer.Body.String())

	// Foreign user's task and unknown task both return 404.
	recForeign := httptest.NewRecorder()
	engine.ServeHTTP(recForeign, httptest.NewRequest(http.MethodGet, "/studio/v1/tasks/task_other_user", nil))
	assert.Equal(t, http.StatusNotFound, recForeign.Code)

	recMissing := httptest.NewRecorder()
	engine.ServeHTTP(recMissing, httptest.NewRequest(http.MethodGet, "/studio/v1/tasks/task_missing", nil))
	assert.Equal(t, http.StatusNotFound, recMissing.Code)

	// Verify studio.BuildStudioCatalog aggregates both el-tools and studio-peer from this registry.
	ch := model.Channel{Name: "peer-ch", Type: constant.ChannelTypeTaskPlugin, Status: common.ChannelStatusEnabled, Key: "k", Group: "default", Models: "elevenlabs/dubbing,peer/upscale"}
	require.NoError(t, db.Create(&ch).Error)
	for _, m := range []string{"elevenlabs/dubbing", "peer/upscale"} {
		require.NoError(t, db.Create(&model.Ability{Group: "default", Model: m, ChannelId: ch.Id, Enabled: true}).Error)
	}
	model.InvalidatePricingCache()

	catalog, err := studio.BuildStudioCatalog(t.Context(), "default", registry)
	require.NoError(t, err)
	catalogIDs := make(map[string]string, len(catalog.Models))
	for _, m := range catalog.Models {
		catalogIDs[m.ID] = m.PluginKey
	}
	assert.Equal(t, "el-tools", catalogIDs["elevenlabs/dubbing"])
	assert.Equal(t, "studio-peer", catalogIDs["peer/upscale"])

	// Reference controller symbol to ensure it stays wired.
	_ = controller.GetStudioCatalog
}

func TestAllMigratedPluginsStudioCatalogAggregation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := setupStudioCatalogDB(t)

	registry := jsplugin.NewRegistry()
	for _, builtinKey := range []string{"el-tools", "rh-audio", "rh-tools"} {
		src, err := plugins.Source(builtinKey)
		require.NoError(t, err)
		_, err = registry.Register(src, jsplugin.Options{Key: builtinKey})
		require.NoError(t, err, builtinKey)
	}
	localDirs := []string{
		"apimart",
		"apimart-midjourney",
		"apimart-suno",
		"apimart-flow-music",
		"apimart-video",
		"seedance-hub",
		"seedance-hx",
		"seedance-sea",
	}
	for _, dir := range localDirs {
		srcBytes, err := os.ReadFile("../plugins/local/" + dir + "/plugin.js")
		require.NoError(t, err, dir)
		_, err = registry.Register(string(srcBytes), jsplugin.Options{})
		require.NoError(t, err, dir)
	}

	generation := registry.Generation()
	require.NotNil(t, generation)
	assert.Len(t, generation.Plugins(), 11)

	// Enable all models from all 11 plugins + 7 ElevenLabs Go sync audio models in "default" group.
	allModels := []string{
		"eleven_v4", "eleven_v4_turbo", "eleven_v3", "eleven_multilingual_v2", "eleven_flash_v2_5",
		"music_v2_5", "elevenlabs-sound",
	}
	pluginModelCount := 0
	for _, p := range generation.Plugins() {
		allModels = append(allModels, p.Meta.Models...)
		pluginModelCount += len(p.Meta.Models)
	}
	assert.Equal(t, 100, pluginModelCount, "expected 100 total models across all 11 migrated plugins")

	ch := model.Channel{
		Name:   "all-studio-models",
		Type:   constant.ChannelTypeTaskPlugin,
		Status: common.ChannelStatusEnabled,
		Key:    "k",
		Group:  "default",
		Models: strings.Join(allModels, ","),
	}
	require.NoError(t, db.Create(&ch).Error)
	for _, m := range allModels {
		require.NoError(t, db.Create(&model.Ability{Group: "default", Model: m, ChannelId: ch.Id, Enabled: true}).Error)
	}
	model.InvalidatePricingCache()

	catalog, err := studio.BuildStudioCatalog(t.Context(), "default", registry)
	require.NoError(t, err)
	assert.Equal(t, 1, catalog.SchemaVersion)
	assert.Len(t, catalog.Models, 107, "expected 100 plugin models + 7 ElevenLabs Go audio models")

	byID := make(map[string]studio.StudioCatalogModel, len(catalog.Models))
	for _, m := range catalog.Models {
		byID[m.ID] = m
		assert.NotEmpty(t, m.DisplayName["en-US"], m.ID)
		assert.NotEmpty(t, m.DisplayName["zh-CN"], m.ID)
		assert.NotEmpty(t, m.Kind, m.ID)
		assert.NotEmpty(t, m.Protocol, m.ID)
		assert.NotEmpty(t, m.Endpoint, m.ID)
	}

	// Spot-check every migrated plugin's catalog metadata, extra_endpoints, and declarative rules.
	assert.Equal(t, "el-tools", byID["elevenlabs/dubbing"].PluginKey)
	assert.Equal(t, "rh-audio", byID["mureka-ai/mureka-v9"].PluginKey)
	assert.Equal(t, "rh-tools", byID["rhart-video/video-upscaler"].PluginKey)
	assert.Equal(t, "am-image", byID["gpt-image-2.6-flare-am"].PluginKey)
	for _, tc := range []struct {
		id      string
		brandID string
	}{
		{id: "nano-banana-3-am", brandID: "google"},
		{id: "nano-banana-3-ext-am", brandID: "google"},
		{id: "seedream-5-5-am", brandID: "bytedance"},
		{id: "muse-image-2-ext-am", brandID: "muse"},
		{id: "flux-3-image-am", brandID: "bfl"},
		{id: "flux-3-image-klein-am", brandID: "bfl"},
		{id: "qwen-image-3.0-am", brandID: "alibaba"},
		{id: "qwen-image-3.0-pro-am", brandID: "alibaba"},
	} {
		m, ok := byID[tc.id]
		require.True(t, ok, tc.id)
		assert.Equal(t, "am-image", m.PluginKey, tc.id)
		assert.Equal(t, tc.brandID, m.BrandID, tc.id)
		assert.Equal(t, "image", m.Kind, tc.id)
		assert.True(t, m.IsNew, tc.id)
	}
	assert.Equal(t, "am-midjourney", byID["midjourney-am"].PluginKey)
	assert.Equal(t, "am-suno", byID["suno-am"].PluginKey)
	assert.Equal(t, "am-flow-music", byID["flowmusic-am"].PluginKey)
	assert.Equal(t, "am-video", byID["seedance-2.5-am"].PluginKey)
	assert.Equal(t, "/am/video/v1/seedance/assets", byID["seedance-2.5-am"].ExtraEndpoints["seedance_assets"])
	magi2 := byID["magi-2-am"]
	assert.Equal(t, "am-video", magi2.PluginKey)
	assert.Equal(t, "MAGI-2", magi2.DisplayName["en-US"])
	assert.Equal(t, "MAGI-2 视频", magi2.DisplayName["zh-CN"])
	assert.Equal(t, "sandai", magi2.BrandID)
	assert.Equal(t, "Sand AI", magi2.BrandName)
	assert.Equal(t, "video", magi2.Kind)
	assert.True(t, magi2.IsNew)
	assert.Equal(t, []string{
		"text_to_video", "image_to_video_frames", "image_to_video_reference",
		"video_to_video", "image_audio_to_video", "audio_to_video",
	}, magi2.Capabilities)
	assert.Contains(t, magi2.Billing.UsageSchema, "upstream_credits")
	magi2CapSlots := magi2.CanvasSlots.(map[string]any)["capability_input_slots"].(map[string]any)
	assert.Len(t, magi2CapSlots, 6)
	assert.Equal(t, "seedance-hub", byID["doubao-seedance-2-5-hub"].PluginKey)
	assert.Equal(t, "/seedance-hub/v1/api/asset", byID["doubao-seedance-2-5-hub"].ExtraEndpoints["asset"])
	assert.NotEmpty(t, byID["doubao-seedance-2-5-hub"].Rules)
	assert.Equal(t, "seedance-hx", byID["doubao-seedance-2-5-hx"].PluginKey)
	assert.Equal(t, "/seedance-hx/api/material", byID["doubao-seedance-2-5-hx"].ExtraEndpoints["asset_create"])
	assert.Equal(t, "seedance-sea", byID["doubao-seedance-2-5-sea"].PluginKey)
	assert.Equal(t, "/seedance-sea/v7/asset/create", byID["doubao-seedance-2-5-sea"].ExtraEndpoints["asset_create"])

	for _, id := range []string{
		"seedance-2.5-am",
		"doubao-seedance-2-5-hub",
		"doubao-seedance-2-5-hx",
		"doubao-seedance-2-5-sea",
	} {
		m, ok := byID[id]
		require.True(t, ok, "%s must exist in studio catalog", id)
		var draftParam *studio.StudioCatalogParameter
		var resParam *studio.StudioCatalogParameter
		for i := range m.Parameters {
			switch m.Parameters[i].Key {
			case "draft":
				draftParam = &m.Parameters[i]
			case "resolution":
				resParam = &m.Parameters[i]
			}
		}
		require.NotNil(t, draftParam, "%s must declare draft parameter", id)
		assert.Equal(t, false, draftParam.Default, "%s draft default must be false", id)
		if id == "seedance-2.5-am" {
			assert.Nil(t, resParam, "%s must not duplicate resolution axis field in parameters", id)
			rm, ok := m.ResolutionMatrix.(map[string]any)
			require.True(t, ok, "%s must declare resolution_matrix", id)
			axes := rm["axes"].(map[string]any)
			assert.Equal(t, "720p", axes["quality_axis"].(map[string]any)["default"], "%s quality_axis default must be 720p", id)
		} else {
			require.NotNil(t, resParam, "%s must declare resolution parameter", id)
			assert.Equal(t, "720p", resParam.Default, "%s resolution default must be 720p", id)
		}
		hasDraftLock := false
		for _, rawRule := range m.Rules {
			rule, ok := rawRule.(map[string]any)
			if !ok {
				continue
			}
			when, _ := rule["when"].(map[string]any)
			lockParams, _ := rule["lock_params"].(map[string]any)
			if when["draft"] == true && lockParams["resolution"] == "480p" {
				hasDraftLock = true
				break
			}
		}
		assert.True(t, hasDraftLock, "%s must retain draft=>480p lock rule", id)
	}

	// Verify fine-grained axes, input_slots, and parameters across Image / Video / Audio / Tool.
	seedreamLiteRM, ok := byID["seedream-5-0-lite-am"].ResolutionMatrix.(map[string]any)
	require.True(t, ok)
	seedreamAxes := seedreamLiteRM["axes"].(map[string]any)
	seedreamQty := seedreamAxes["quantity_axis"].(map[string]any)["options"].([]any)
	assert.Len(t, seedreamQty, 15, "seedream-5-0-lite-am must expose quantity_axis 1..15")

	seedance25RM, ok := byID["doubao-seedance-2-5-hub"].ResolutionMatrix.(map[string]any)
	require.True(t, ok)
	seedance25Axes := seedance25RM["axes"].(map[string]any)
	seedance25Dur := seedance25Axes["duration_axis"].(map[string]any)["options"].([]any)
	assert.Len(t, seedance25Dur, 28, "doubao-seedance-2-5-hub must expose duration_axis [-1, 4..30]")
	seedance25Slots := byID["doubao-seedance-2-5-hub"].CanvasSlots.(map[string]any)["input_slots"].([]any)
	assert.GreaterOrEqual(t, len(seedance25Slots), 5)

	for _, tc := range []struct {
		id   string
		want []any
	}{
		{id: "doubao-seedance-2-0-hub", want: []any{"480p", "720p", "1080p", "4k"}},
		{id: "doubao-seedance-2-5-hub", want: []any{"480p", "720p", "1080p"}},
		{id: "doubao-seedance-2-0-hx", want: []any{"480p", "720p", "1080p", "4k"}},
		{id: "doubao-seedance-2-5-hx", want: []any{"480p", "720p", "1080p"}},
		{id: "doubao-seedance-2-0-sea", want: []any{"480p", "720p", "1080p", "4k"}},
		{id: "doubao-seedance-2-5-sea", want: []any{"480p", "720p", "1080p"}},
	} {
		rm, ok := byID[tc.id].ResolutionMatrix.(map[string]any)
		require.True(t, ok, tc.id)
		axes := rm["axes"].(map[string]any)
		qa := axes["quality_axis"].(map[string]any)
		assert.Equal(t, tc.want, qa["options"], "%s quality_axis.options must exclude maxDuration", tc.id)
		var resOptions any
		for _, p := range byID[tc.id].Parameters {
			if p.Key == "resolution" {
				resOptions = p.Options
				break
			}
		}
		assert.Equal(t, tc.want, resOptions, "%s resolution param options must exclude maxDuration", tc.id)
	}

	seedAudio := byID["bytedance/doubao-seed-audio-1.0"]
	seedAudioParamKeys := make([]string, 0, len(seedAudio.Parameters))
	for _, p := range seedAudio.Parameters {
		seedAudioParamKeys = append(seedAudioParamKeys, p.Key)
	}
	assert.Contains(t, seedAudioParamKeys, "speaker")
	assert.Contains(t, seedAudioParamKeys, "sample_rate")
	assert.Contains(t, seedAudioParamKeys, "pitch_rate")
	assert.Contains(t, seedAudioParamKeys, "reference_start")
	assert.Contains(t, seedAudioParamKeys, "reference_end")

	for _, tc := range []struct {
		id   string
		kind string
		caps []string
	}{
		{id: "bytedance/doubao-seed-audio-1.5/audio-generation", kind: "audio", caps: []string{"audio_generation"}},
		{id: "bytedance/doubao-seed-audio-1.5/video-voice-over", kind: "audio", caps: []string{"video_voice_over", "audio_generation"}},
		{id: "bytedance/doubao-seed-audio-1.5/audio-separation", kind: "tool", caps: []string{"stem_separation"}},
		{id: "bytedance/doubao-seed-audio-1.5/video-dubbing", kind: "tool", caps: []string{"dubbing"}},
	} {
		m, ok := byID[tc.id]
		require.True(t, ok, tc.id)
		assert.Equal(t, "rh-audio", m.PluginKey, tc.id)
		assert.Equal(t, "bytedance", m.BrandID, tc.id)
		assert.Equal(t, tc.kind, m.Kind, tc.id)
		assert.Equal(t, tc.caps, m.Capabilities, tc.id)
		assert.True(t, m.IsNew, tc.id)
		assert.Contains(t, m.Billing.UsageSchema, "upstream_cny", tc.id)
	}
	assert.NotEmpty(t, byID["bytedance/doubao-seed-audio-1.5/video-dubbing"].Rules)
	sepModel := byID["bytedance/doubao-seed-audio-1.5/audio-separation"]
	require.GreaterOrEqual(t, len(sepModel.Parameters), 3)
	var sepPromptParam *studio.StudioCatalogParameter
	sepParamKeys := make([]string, 0, len(sepModel.Parameters))
	for i := range sepModel.Parameters {
		p := &sepModel.Parameters[i]
		sepParamKeys = append(sepParamKeys, p.Key)
		if p.Key == "prompt" {
			sepPromptParam = p
		}
	}
	assert.Contains(t, sepParamKeys, "prompt")
	assert.Contains(t, sepParamKeys, "outputFormat")
	assert.Contains(t, sepParamKeys, "sampleRate")
	require.NotNil(t, sepPromptParam)
	assert.Equal(t, "string", sepPromptParam.Type)
	assert.True(t, sepPromptParam.Required)
	assert.NotEmpty(t, sepPromptParam.Label["en-US"])
	assert.NotEmpty(t, sepPromptParam.Label["zh-CN"])
	assert.NotEmpty(t, sepPromptParam.Description["en-US"])
	assert.NotEmpty(t, sepPromptParam.Description["zh-CN"])

	ttsV4 := byID["eleven_v4"]
	require.NotEmpty(t, ttsV4.Parameters)
	assert.Equal(t, "EXAVITQu4vr4xnSDxMaL", ttsV4.Parameters[0].Default)
	musicV25 := byID["music_v2_5"]
	require.NotNil(t, musicV25.Parameters[0].Step)
	assert.Equal(t, 1.0, *musicV25.Parameters[0].Step)
	soundFX := byID["elevenlabs-sound"]
	require.NotNil(t, soundFX.Parameters[0].Step)
	assert.Equal(t, 0.5, *soundFX.Parameters[0].Step)

	dubbingSlots := byID["elevenlabs/dubbing"].CanvasSlots.(map[string]any)["input_slots"].([]any)
	require.Len(t, dubbingSlots, 1)
	assert.EqualValues(t, 500, dubbingSlots[0].(map[string]any)["max_size_mb"])

	// Verify shared POST /studio/v1/tasks route group contains all 11 plugins simultaneously without conflict.
	foundSharedSubmit := false
	foundSharedQuery := false
	for _, group := range generation.RouteGroups() {
		if group.Method == http.MethodPost && group.GinPath == "/studio/v1/tasks" {
			foundSharedSubmit = true
			assert.Len(t, group.Bindings, 11)
		}
		if group.Method == http.MethodGet && strings.HasPrefix(group.GinPath, "/studio/v1/tasks/:") {
			foundSharedQuery = true
			assert.Len(t, group.Bindings, 11)
		}
	}
	assert.True(t, foundSharedSubmit)
	assert.True(t, foundSharedQuery)
}
