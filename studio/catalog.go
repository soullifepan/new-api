package studio

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
)

const StudioCatalogSchemaVersion = 1

var validCatalogKinds = []string{"image", "video", "audio", "tool", "text"}

// StudioCatalogResponse is the payload returned by GET /api/studio/v1/catalog.
type StudioCatalogResponse struct {
	SchemaVersion  int                  `json:"schema_version"`
	CatalogVersion string               `json:"catalog_version"`
	Currency       string               `json:"currency"`
	GroupRatio     map[string]float64   `json:"group_ratio"`
	Models         []StudioCatalogModel `json:"models"`
}

// StudioCatalogModel describes a single user-visible model in the Studio catalog.
type StudioCatalogModel struct {
	ID                     string                   `json:"id"`
	DisplayName            map[string]string        `json:"display_name"`
	BrandID                string                   `json:"brand_id"`
	BrandName              string                   `json:"brand_name"`
	Kind                   string                   `json:"kind"`
	Protocol               string                   `json:"protocol"`
	Endpoint               string                   `json:"endpoint"`
	ExtraEndpoints         map[string]string        `json:"extra_endpoints"`
	PluginKey              string                   `json:"plugin_key"`
	IsNew                  bool                     `json:"is_new"`
	Capabilities           []string                 `json:"capabilities"`
	CanvasSlots            any                      `json:"canvas_slots"`
	ResolutionMatrix       any                      `json:"resolution_matrix"`
	Parameters             []StudioCatalogParameter `json:"parameters"`
	Rules                  []any                    `json:"rules"`
	VoiceEndpoints         map[string]string        `json:"voice_endpoints"`
	EnabledGroups          []string                 `json:"enabled_groups"`
	SupportedEndpointTypes []string                 `json:"supported_endpoint_types"`
	Billing                StudioCatalogBilling     `json:"billing"`
}

// StudioCatalogParameter describes one declarative UI/API parameter for a model.
type StudioCatalogParameter struct {
	Key         string            `json:"key"`
	Type        string            `json:"type"`
	Required    bool              `json:"required,omitempty"`
	Default     any               `json:"default,omitempty"`
	Min         *float64          `json:"min,omitempty"`
	Max         *float64          `json:"max,omitempty"`
	Step        *float64          `json:"step,omitempty"`
	Options     []any             `json:"options,omitempty"`
	Label       map[string]string `json:"label,omitempty"`
	Description map[string]string `json:"description,omitempty"`
}

// StudioCatalogBilling carries pricing and usage-schema metadata for a catalog model.
// It exposes both the compact Studio fields (mode/expr/usage_schema/examples) and
// the full /api/pricing fields required by estimate_cost and ModelCatalogPricingDisplay.
type StudioCatalogBilling struct {
	Mode                  string                               `json:"mode"`
	Expr                  string                               `json:"expr"`
	UsageSchema           map[string]jsplugin.UsageFieldSchema `json:"usage_schema"`
	Examples              []jsplugin.UsageExample              `json:"examples"`
	QuotaType             int                                  `json:"quota_type"`
	ModelRatio            float64                              `json:"model_ratio"`
	CompletionRatio       float64                              `json:"completion_ratio"`
	ModelPrice            float64                              `json:"model_price"`
	BillingMode           string                               `json:"billing_mode"`
	BillingExpr           string                               `json:"billing_expr"`
	BillingUsageSchema    map[string]jsplugin.UsageFieldSchema `json:"billing_usage_schema"`
	BillingUsageExamples  []jsplugin.UsageExample              `json:"billing_usage_examples"`
	BillingPluginVariants []model.PricingPluginVariant         `json:"billing_plugin_variants"`
}

// StudioCatalogETag formats a strong HTTP ETag header value from catalog_version.
func StudioCatalogETag(catalogVersion string) string {
	return `"` + catalogVersion + `"`
}

// MatchesIfNoneMatch reports whether an If-None-Match header matches etag.
func MatchesIfNoneMatch(headerValue, etag string) bool {
	if strings.TrimSpace(headerValue) == "" || etag == "" {
		return false
	}
	target := strings.TrimPrefix(strings.TrimSpace(etag), "W/")
	for part := range strings.SplitSeq(headerValue, ",") {
		candidate := strings.TrimSpace(part)
		if candidate == "*" {
			return true
		}
		candidate = strings.TrimPrefix(candidate, "W/")
		if candidate == target {
			return true
		}
	}
	return false
}

// StudioCatalogOptions narrows catalog visibility for scoped callers such as API tokens.
type StudioCatalogOptions struct {
	// ExplicitGroups, when true, restricts catalog visibility and group_ratio to
	// Groups (an empty Groups slice yields zero visible models).
	ExplicitGroups     bool
	Groups             []string
	ModelLimitsEnabled bool
	ModelLimits        map[string]bool
}

// BuildStudioCatalog constructs the permission-filtered Studio catalog for userGroup.
func BuildStudioCatalog(ctx context.Context, userGroup string, registry *jsplugin.Registry) (*StudioCatalogResponse, error) {
	return BuildStudioCatalogWithOptions(ctx, userGroup, registry, StudioCatalogOptions{})
}

// BuildStudioCatalogWithOptions constructs the permission-filtered Studio catalog
// for userGroup with optional token-level group and model-limit restrictions.
func BuildStudioCatalogWithOptions(
	ctx context.Context,
	userGroup string,
	registry *jsplugin.Registry,
	opts StudioCatalogOptions,
) (*StudioCatalogResponse, error) {
	if registry == nil {
		registry = jsplugin.DefaultRegistry
	}

	usableGroups := service.GetUserUsableGroups(userGroup)
	if opts.ExplicitGroups {
		scoped := make(map[string]string, len(opts.Groups))
		for _, g := range opts.Groups {
			g = strings.TrimSpace(g)
			if g == "" {
				continue
			}
			if desc, ok := usableGroups[g]; ok {
				scoped[g] = desc
			} else if g == userGroup {
				scoped[g] = "User group"
			}
		}
		usableGroups = scoped
	}
	groupNames := make([]string, 0, len(usableGroups))
	for name := range usableGroups {
		groupNames = append(groupNames, name)
	}
	slices.Sort(groupNames)

	allGroupRatios := ratio_setting.GetGroupRatioCopy()
	groupRatio := make(map[string]float64, len(groupNames))
	for _, name := range groupNames {
		if ratio, ok := ratio_setting.GetGroupGroupRatio(userGroup, name); ok {
			groupRatio[name] = ratio
		} else if ratio, ok := allGroupRatios[name]; ok {
			groupRatio[name] = ratio
		}
	}

	// Step 1: determine the authoritative set of models visible to the user/token first.
	// Public pricing must never grant visibility to models outside this set.
	visibleModels := service.GetGroupsEnabledModels(groupNames)
	slices.Sort(visibleModels)
	visibleModels = slices.Compact(visibleModels)
	if opts.ModelLimitsEnabled {
		filtered := make([]string, 0, len(visibleModels))
		for _, modelID := range visibleModels {
			matched := ratio_setting.RoutingMatchModelName(modelID)
			if opts.ModelLimits[modelID] || opts.ModelLimits[matched] {
				filtered = append(filtered, modelID)
			}
		}
		visibleModels = filtered
	}
	visibleSet := make(map[string]struct{}, len(visibleModels))
	for _, modelID := range visibleModels {
		visibleSet[modelID] = struct{}{}
	}

	// Step 2: associate pricing only for user-visible models.
	pricingByModel := make(map[string]model.Pricing, len(visibleModels))
	if len(visibleSet) > 0 {
		for _, item := range model.GetPricing() {
			if _, ok := visibleSet[item.ModelName]; !ok {
				continue
			}
			if !pricingVisibleToGroups(item.EnableGroup, usableGroups) {
				continue
			}
			pricingByModel[item.ModelName] = item
		}
	}
	vendorByID := make(map[int]model.PricingVendor)
	for _, vendor := range model.GetVendors() {
		vendorByID[vendor.ID] = vendor
	}

	// Step 3: aggregate declarative studioCatalog exports from enabled JS plugins.
	var genNumber uint64
	pluginCatalog := make(map[string]StudioCatalogModel)
	pluginByModel := make(map[string]*jsplugin.LoadedPlugin)
	generation := registry.Generation()
	if generation != nil {
		genNumber = generation.Number
		for _, plugin := range generation.Plugins() {
			for _, declared := range plugin.Meta.Models {
				if _, exists := pluginByModel[declared]; !exists {
					pluginByModel[declared] = plugin
				}
			}
			if !plugin.Engine.HasExport("studioCatalog") {
				continue
			}
			exported, err := plugin.Engine.Export(ctx, "studioCatalog")
			if err != nil {
				common.SysLog(common.LogText("studio catalog export failed for plugin %s: %v", plugin.Meta.Key, err))
				continue
			}
			for _, entry := range parsePluginStudioCatalog(plugin, exported) {
				if _, visible := visibleSet[entry.ID]; !visible {
					continue
				}
				if _, exists := pluginCatalog[entry.ID]; !exists {
					pluginCatalog[entry.ID] = entry
				}
			}
		}
	}

	// Step 4: merge plugin catalog, built-in ElevenLabs Go audio catalog, and minimal fallback.
	builtins := builtinElevenLabsCatalogModels()
	models := make([]StudioCatalogModel, 0, len(visibleModels))
	for _, modelID := range visibleModels {
		var entry StudioCatalogModel
		switch {
		case hasModel(pluginCatalog, modelID):
			entry = pluginCatalog[modelID]
		case hasModel(builtins, modelID):
			entry = builtins[modelID]
		default:
			entry = buildFallbackCatalogModel(modelID, pricingByModel[modelID], vendorByID, pluginByModel[modelID])
		}
		entry = normalizeCatalogModel(entry)
		pricingItem, hasPricing := pricingByModel[modelID]
		if hasPricing {
			entry.EnabledGroups = intersectEnabledGroups(pricingItem.EnableGroup, usableGroups, groupNames)
			entry.SupportedEndpointTypes = endpointTypesToStrings(pricingItem.SupportedEndpointTypes)
		} else {
			entry.EnabledGroups = []string{}
			entry.SupportedEndpointTypes = []string{}
		}
		entry.Billing = resolveCatalogBilling(modelID, entry.PluginKey, pricingByModel, pluginByModel)
		models = append(models, entry)
	}

	currency := strings.TrimSpace(operation_setting.GetQuotaDisplayType())
	if currency == "" {
		currency = operation_setting.QuotaDisplayTypeUSD
	}

	resp := &StudioCatalogResponse{
		SchemaVersion: StudioCatalogSchemaVersion,
		Currency:      currency,
		GroupRatio:    groupRatio,
		Models:        models,
	}
	version, err := computeCatalogVersion(genNumber, resp)
	if err != nil {
		return nil, err
	}
	resp.CatalogVersion = version
	return resp, nil
}

func hasModel(m map[string]StudioCatalogModel, id string) bool {
	_, ok := m[id]
	return ok
}

func pricingVisibleToGroups(enableGroups []string, usableGroups map[string]string) bool {
	if len(enableGroups) == 0 {
		return true
	}
	if slices.Contains(enableGroups, "all") {
		return true
	}
	for _, g := range enableGroups {
		if _, ok := usableGroups[g]; ok {
			return true
		}
	}
	return false
}

func computeCatalogVersion(genNumber uint64, resp *StudioCatalogResponse) (string, error) {
	payload, err := common.Marshal(struct {
		SchemaVersion int                  `json:"schema_version"`
		Generation    uint64               `json:"generation"`
		Currency      string               `json:"currency"`
		GroupRatio    map[string]float64   `json:"group_ratio"`
		Models        []StudioCatalogModel `json:"models"`
	}{
		SchemaVersion: resp.SchemaVersion,
		Generation:    genNumber,
		Currency:      resp.Currency,
		GroupRatio:    resp.GroupRatio,
		Models:        resp.Models,
	})
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(payload)
	return fmt.Sprintf("g%d-%s", genNumber, hex.EncodeToString(sum[:8])), nil
}

func parsePluginStudioCatalog(plugin *jsplugin.LoadedPlugin, exported any) []StudioCatalogModel {
	root, ok := exported.(map[string]any)
	if !ok || root == nil {
		return nil
	}
	rawModels, ok := root["models"].([]any)
	if !ok || len(rawModels) == 0 {
		return nil
	}
	result := make([]StudioCatalogModel, 0, len(rawModels))
	for _, rawItem := range rawModels {
		itemMap, ok := rawItem.(map[string]any)
		if !ok || itemMap == nil {
			continue
		}
		entry, valid := decodePluginCatalogModel(plugin, itemMap)
		if !valid {
			continue
		}
		result = append(result, entry)
	}
	return result
}

func decodePluginCatalogModel(plugin *jsplugin.LoadedPlugin, raw map[string]any) (StudioCatalogModel, bool) {
	encoded, err := common.Marshal(raw)
	if err != nil {
		return StudioCatalogModel{}, false
	}
	var entry StudioCatalogModel
	if err := common.Unmarshal(encoded, &entry); err != nil {
		return StudioCatalogModel{}, false
	}
	entry.ID = strings.TrimSpace(entry.ID)
	if entry.ID == "" || !slices.Contains(plugin.Meta.Models, entry.ID) {
		return StudioCatalogModel{}, false
	}
	if !slices.Contains(validCatalogKinds, entry.Kind) {
		return StudioCatalogModel{}, false
	}
	entry.PluginKey = plugin.Meta.Key
	if len(entry.Capabilities) == 0 {
		if capability, ok := raw["capability"].(string); ok && strings.TrimSpace(capability) != "" {
			entry.Capabilities = []string{strings.TrimSpace(capability)}
		}
	}
	if entry.CanvasSlots == nil {
		if inputSlots, exists := raw["input_slots"]; exists && inputSlots != nil {
			entry.CanvasSlots = map[string]any{"input_slots": inputSlots}
		}
	}
	return normalizeCatalogModel(entry), true
}

func normalizeCatalogModel(entry StudioCatalogModel) StudioCatalogModel {
	if entry.DisplayName == nil {
		entry.DisplayName = map[string]string{}
	}
	en := firstNonEmpty(entry.DisplayName["en-US"], entry.DisplayName["en"], entry.ID)
	zh := firstNonEmpty(entry.DisplayName["zh-CN"], entry.DisplayName["zh"], en)
	entry.DisplayName = map[string]string{
		"en-US": en,
		"zh-CN": zh,
	}
	if !slices.Contains(validCatalogKinds, entry.Kind) {
		entry.Kind = "text"
	}
	if entry.ExtraEndpoints == nil {
		entry.ExtraEndpoints = map[string]string{}
	}
	if entry.Capabilities == nil {
		entry.Capabilities = []string{}
	}
	if entry.Parameters == nil {
		entry.Parameters = []StudioCatalogParameter{}
	}
	if entry.Rules == nil {
		entry.Rules = []any{}
	}
	if entry.EnabledGroups == nil {
		entry.EnabledGroups = []string{}
	}
	if entry.SupportedEndpointTypes == nil {
		entry.SupportedEndpointTypes = []string{}
	}
	return entry
}

func intersectEnabledGroups(enableGroups []string, usableGroups map[string]string, sortedUsable []string) []string {
	if slices.Contains(enableGroups, "all") {
		out := make([]string, len(sortedUsable))
		copy(out, sortedUsable)
		return out
	}
	out := make([]string, 0, len(enableGroups))
	for _, g := range enableGroups {
		if _, ok := usableGroups[g]; ok {
			out = append(out, g)
		}
	}
	slices.Sort(out)
	return slices.Compact(out)
}

func endpointTypesToStrings(types []constant.EndpointType) []string {
	if len(types) == 0 {
		return []string{}
	}
	out := make([]string, 0, len(types))
	for _, t := range types {
		if s := strings.TrimSpace(string(t)); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if trimmed := strings.TrimSpace(value); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func buildFallbackCatalogModel(
	modelID string,
	pricing model.Pricing,
	vendorByID map[int]model.PricingVendor,
	plugin *jsplugin.LoadedPlugin,
) StudioCatalogModel {
	brandName := strings.TrimSpace(pricing.OwnerBy)
	if brandName == "" && pricing.VendorID > 0 {
		if vendor, ok := vendorByID[pricing.VendorID]; ok {
			brandName = strings.TrimSpace(vendor.Name)
		}
	}
	brandID := strings.ToLower(strings.ReplaceAll(brandName, " ", "_"))

	pluginKey := ""
	if plugin != nil {
		pluginKey = plugin.Meta.Key
	}

	kind, protocol, endpoint := inferFallbackEndpoint(pricing.SupportedEndpointTypes)
	return StudioCatalogModel{
		ID: modelID,
		DisplayName: map[string]string{
			"en-US": modelID,
			"zh-CN": modelID,
		},
		BrandID:        brandID,
		BrandName:      brandName,
		Kind:           kind,
		Protocol:       protocol,
		Endpoint:       endpoint,
		ExtraEndpoints: map[string]string{},
		PluginKey:      pluginKey,
		Capabilities:   []string{},
		Parameters:     []StudioCatalogParameter{},
		Rules:          []any{},
	}
}

func inferFallbackEndpoint(endpointTypes []constant.EndpointType) (kind, protocol, endpoint string) {
	if len(endpointTypes) == 0 {
		return "text", "", ""
	}
	first := endpointTypes[0]
	if info, ok := common.GetDefaultEndpointInfo(first); ok {
		endpoint = info.Path
	}
	switch first {
	case constant.EndpointTypeImageGeneration:
		return "image", string(first), endpoint
	case constant.EndpointTypeOpenAIVideo:
		return "video", string(first), endpoint
	default:
		return "text", string(first), endpoint
	}
}

func resolveCatalogBilling(
	modelID string,
	pluginKey string,
	pricingByModel map[string]model.Pricing,
	pluginByModel map[string]*jsplugin.LoadedPlugin,
) StudioCatalogBilling {
	billing := StudioCatalogBilling{
		UsageSchema:           map[string]jsplugin.UsageFieldSchema{},
		Examples:              []jsplugin.UsageExample{},
		BillingUsageSchema:    map[string]jsplugin.UsageFieldSchema{},
		BillingUsageExamples:  []jsplugin.UsageExample{},
		BillingPluginVariants: []model.PricingPluginVariant{},
	}
	if pricing, ok := pricingByModel[modelID]; ok {
		billing.QuotaType = pricing.QuotaType
		billing.ModelRatio = pricing.ModelRatio
		billing.CompletionRatio = pricing.CompletionRatio
		billing.ModelPrice = pricing.ModelPrice
		billing.BillingMode = pricing.BillingMode
		billing.BillingExpr = pricing.BillingExpr
		if pricing.BillingUsageSchema != nil {
			billing.BillingUsageSchema = jsplugin.CloneUsageSchema(pricing.BillingUsageSchema)
		}
		if pricing.BillingUsageExamples != nil {
			billing.BillingUsageExamples = jsplugin.CloneUsageExamples(pricing.BillingUsageExamples)
		}
		if len(pricing.BillingPluginVariants) > 0 {
			variants := make([]model.PricingPluginVariant, len(pricing.BillingPluginVariants))
			for i, v := range pricing.BillingPluginVariants {
				v.BillingUsageSchema = jsplugin.CloneUsageSchema(v.BillingUsageSchema)
				v.BillingUsageExamples = jsplugin.CloneUsageExamples(v.BillingUsageExamples)
				variants[i] = v
			}
			billing.BillingPluginVariants = variants
		}

		matchedVariant := false
		if pluginKey != "" {
			for _, variant := range pricing.BillingPluginVariants {
				if variant.PluginKey != pluginKey {
					continue
				}
				billing.Mode = variant.BillingMode
				billing.Expr = variant.BillingExpr
				if variant.BillingUsageSchema != nil {
					billing.UsageSchema = jsplugin.CloneUsageSchema(variant.BillingUsageSchema)
				}
				if variant.BillingUsageExamples != nil {
					billing.Examples = jsplugin.CloneUsageExamples(variant.BillingUsageExamples)
				}
				matchedVariant = true
				break
			}
		}
		if !matchedVariant {
			billing.Mode = pricing.BillingMode
			billing.Expr = pricing.BillingExpr
			if pricing.BillingUsageSchema != nil {
				billing.UsageSchema = jsplugin.CloneUsageSchema(pricing.BillingUsageSchema)
			}
			if pricing.BillingUsageExamples != nil {
				billing.Examples = jsplugin.CloneUsageExamples(pricing.BillingUsageExamples)
			}
		}
		if billing.Mode == "" {
			if pricing.QuotaType == 1 {
				billing.Mode = "fixed_price"
			} else {
				billing.Mode = "ratio"
			}
		}
	}
	if len(billing.UsageSchema) == 0 {
		if plugin, ok := pluginByModel[modelID]; ok && plugin != nil {
			schema, examples := plugin.Meta.UsageForModel(modelID)
			if len(schema) > 0 {
				billing.UsageSchema = jsplugin.CloneUsageSchema(schema)
				if len(billing.BillingUsageSchema) == 0 {
					billing.BillingUsageSchema = jsplugin.CloneUsageSchema(schema)
				}
			}
			if len(examples) > 0 {
				if len(billing.Examples) == 0 {
					billing.Examples = jsplugin.CloneUsageExamples(examples)
				}
				if len(billing.BillingUsageExamples) == 0 {
					billing.BillingUsageExamples = jsplugin.CloneUsageExamples(examples)
				}
			}
		}
	}
	if billing.UsageSchema == nil {
		billing.UsageSchema = map[string]jsplugin.UsageFieldSchema{}
	}
	if billing.Examples == nil {
		billing.Examples = []jsplugin.UsageExample{}
	}
	if billing.BillingUsageSchema == nil {
		billing.BillingUsageSchema = map[string]jsplugin.UsageFieldSchema{}
	}
	if billing.BillingUsageExamples == nil {
		billing.BillingUsageExamples = []jsplugin.UsageExample{}
	}
	if billing.BillingPluginVariants == nil {
		billing.BillingPluginVariants = []model.PricingPluginVariant{}
	}
	return billing
}

func builtinElevenLabsCatalogModels() map[string]StudioCatalogModel {
	voiceEndpoints := map[string]string{
		"list":   "/v1/elevenlabs/voices",
		"clone":  "/v1/elevenlabs/voices",
		"edit":   "/v1/elevenlabs/voices/{voice_id}/edit",
		"delete": "/v1/elevenlabs/voices/{voice_id}",
	}
	ttsParams := func(withTimestamps bool) []StudioCatalogParameter {
		speedMin, speedMax, speedStep := 0.7, 1.2, 0.05
		params := []StudioCatalogParameter{
			{
				Key:         "voice",
				Type:        "string",
				Required:    true,
				Default:     "EXAVITQu4vr4xnSDxMaL",
				Label:       map[string]string{"en-US": "Voice", "zh-CN": "音色"},
				Description: map[string]string{"en-US": "ElevenLabs voice ID from the voice library.", "zh-CN": "ElevenLabs 音色库中的音色 ID。"},
			},
			{
				Key:         "speed",
				Type:        "number",
				Default:     1.0,
				Min:         &speedMin,
				Max:         &speedMax,
				Step:        &speedStep,
				Label:       map[string]string{"en-US": "Speed", "zh-CN": "语速"},
				Description: map[string]string{"en-US": "Speech speed.", "zh-CN": "语音语速。"},
			},
			{
				Key:         "response_format",
				Type:        "enum",
				Default:     "mp3",
				Options:     []any{"mp3", "wav"},
				Label:       map[string]string{"en-US": "Audio Format", "zh-CN": "音频格式"},
				Description: map[string]string{"en-US": "Output audio format.", "zh-CN": "输出音频格式。"},
			},
		}
		if withTimestamps {
			params = append(params, StudioCatalogParameter{
				Key:         "with_timestamps",
				Type:        "boolean",
				Default:     false,
				Label:       map[string]string{"en-US": "With Timestamps", "zh-CN": "返回时间戳"},
				Description: map[string]string{"en-US": "Also generate an SRT subtitle file from the speech timestamps.", "zh-CN": "同时基于语音时间戳生成 SRT 字幕文件。"},
			})
		}
		return params
	}
	newTTS := func(id, enName, zhName string, isNew, supportsTimestamps bool) StudioCatalogModel {
		extra := map[string]string{}
		capabilities := []string{"tts", "voice_clone"}
		if supportsTimestamps {
			extra["with_timestamps"] = "/v1/audio/speech/with-timestamps"
			capabilities = []string{"tts", "speech_with_timestamps", "voice_clone"}
		}
		voices := make(map[string]string, len(voiceEndpoints))
		maps.Copy(voices, voiceEndpoints)
		return StudioCatalogModel{
			ID:             id,
			DisplayName:    map[string]string{"en-US": enName, "zh-CN": zhName},
			BrandID:        "elevenlabs",
			BrandName:      "ElevenLabs",
			Kind:           "audio",
			Protocol:       "openai_speech",
			Endpoint:       "/v1/audio/speech",
			ExtraEndpoints: extra,
			IsNew:          isNew,
			Capabilities:   capabilities,
			Parameters:     ttsParams(supportsTimestamps),
			Rules:          []any{},
			VoiceEndpoints: voices,
		}
	}

	musicMin, musicMax, musicStep := 3.0, 600.0, 1.0
	soundMin, soundMax, soundStep := 0.5, 30.0, 0.5
	influenceMin, influenceMax, influenceStep := 0.0, 1.0, 0.05

	return map[string]StudioCatalogModel{
		"eleven_v4":              newTTS("eleven_v4", "ElevenLabs v4", "ElevenLabs v4", true, true),
		"eleven_v4_turbo":        newTTS("eleven_v4_turbo", "ElevenLabs v4 Turbo", "ElevenLabs v4 Turbo", true, false),
		"eleven_v3":              newTTS("eleven_v3", "ElevenLabs v3", "ElevenLabs v3", false, true),
		"eleven_multilingual_v2": newTTS("eleven_multilingual_v2", "ElevenLabs Multilingual v2", "ElevenLabs 多语言 v2", false, true),
		"eleven_flash_v2_5":      newTTS("eleven_flash_v2_5", "ElevenLabs Flash v2.5", "ElevenLabs Flash v2.5", false, true),
		DefaultElevenLabsMusicModel: {
			ID:             DefaultElevenLabsMusicModel,
			DisplayName:    map[string]string{"en-US": "ElevenLabs Music v2.5", "zh-CN": "ElevenLabs 音乐 v2.5"},
			BrandID:        "elevenlabs",
			BrandName:      "ElevenLabs",
			Kind:           "audio",
			Protocol:       "studio_music_v1",
			Endpoint:       "/v1/music",
			ExtraEndpoints: map[string]string{},
			IsNew:          true,
			Capabilities:   []string{"music_generation"},
			Parameters: []StudioCatalogParameter{
				{
					Key:         "duration",
					Type:        "number",
					Default:     30,
					Min:         &musicMin,
					Max:         &musicMax,
					Step:        &musicStep,
					Label:       map[string]string{"en-US": "Duration (seconds)", "zh-CN": "时长（秒）"},
					Description: map[string]string{"en-US": "Music duration in seconds.", "zh-CN": "音乐时长（秒）。"},
				},
				{
					Key:         "force_instrumental",
					Type:        "boolean",
					Default:     false,
					Label:       map[string]string{"en-US": "Instrumental Only", "zh-CN": "纯音乐"},
					Description: map[string]string{"en-US": "Generate instrumental music without vocals.", "zh-CN": "仅生成纯音乐，不包含人声。"},
				},
			},
			Rules: []any{},
		},
		ElevenLabsSoundModel: {
			ID:             ElevenLabsSoundModel,
			DisplayName:    map[string]string{"en-US": "ElevenLabs Sound Effects", "zh-CN": "ElevenLabs 音效生成"},
			BrandID:        "elevenlabs",
			BrandName:      "ElevenLabs",
			Kind:           "audio",
			Protocol:       "studio_sound_v1",
			Endpoint:       "/v1/sound-generation",
			ExtraEndpoints: map[string]string{},
			IsNew:          true,
			Capabilities:   []string{"sound_generation"},
			Parameters: []StudioCatalogParameter{
				{
					Key:         "duration_seconds",
					Type:        "number",
					Min:         &soundMin,
					Max:         &soundMax,
					Step:        &soundStep,
					Label:       map[string]string{"en-US": "Duration (seconds)", "zh-CN": "时长（秒）"},
					Description: map[string]string{"en-US": "Sound effect duration in seconds.", "zh-CN": "音效时长（秒）。"},
				},
				{
					Key:         "prompt_influence",
					Type:        "number",
					Default:     0.3,
					Min:         &influenceMin,
					Max:         &influenceMax,
					Step:        &influenceStep,
					Label:       map[string]string{"en-US": "Prompt Influence", "zh-CN": "提示词权重"},
					Description: map[string]string{"en-US": "How closely the generated sound follows the prompt.", "zh-CN": "生成音效对提示词的遵循程度。"},
				},
				{
					Key:         "loop",
					Type:        "boolean",
					Default:     false,
					Label:       map[string]string{"en-US": "Loop", "zh-CN": "无缝循环"},
					Description: map[string]string{"en-US": "Generate a seamlessly looping sound effect.", "zh-CN": "生成可无缝循环的音效。"},
				},
			},
			Rules: []any{},
		},
	}
}
