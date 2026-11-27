package plugins_test

import (
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAPIMartLocalPluginFixturesAndBillingHooks(t *testing.T) {
	for _, testCase := range []struct {
		key, reservationModel string
		reservationRequest    map[string]any
		completion            map[string]any
		wantReservation       map[string]any
		wantCompletion        map[string]any
	}{
		{
			key:              "apimart",
			reservationModel: "gpt-image-2-official-am",
			reservationRequest: map[string]any{"model": "gpt-image-2-official-am", "resolution": "2k", "quality": "medium", "n": 2,
				"image_urls": []any{"https://example.test/a.png", "https://example.test/b.png"}},
			completion:      map[string]any{"code": 200, "data": map[string]any{"status": "completed", "credits_cost": 0.04792}},
			wantReservation: map[string]any{"upstream_credits": 2.448},
			wantCompletion:  map[string]any{"upstream_credits": 0.04792},
		},
		{
			key:              "apimart-video",
			reservationModel: "minimax-h3-context-ir-am",
			reservationRequest: map[string]any{"model": "minimax-h3-context-ir-am", "prompt": "ocean sunrise", "duration": 5,
				"aspect_ratio": "16:9"},
			completion:      map[string]any{"code": 200, "data": map[string]any{"status": "completed", "cost": 0.1265, "credits_cost": 1.265}},
			wantReservation: map[string]any{"upstream_credits": 0.8},
			wantCompletion:  map[string]any{"upstream_credits": 1.265},
		},
	} {
		t.Run(testCase.key, func(t *testing.T) {
			source, err := os.ReadFile("local/" + testCase.key + "/plugin.js")
			require.NoError(t, err)
			fixture, err := os.ReadFile("local/" + testCase.key + "/" + testCase.key + ".fixture.json")
			require.NoError(t, err)
			report, err := jsplugin.ReplayFixture(t.Context(), string(source), fixture)
			require.NoError(t, err)
			assert.Equal(t, report.Total, report.Passed)

			plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
			require.NoError(t, err)
			reservation, err := plugin.Engine.Call(t.Context(), "extractUsage", map[string]any{"model": testCase.reservationModel, "requestBody": testCase.reservationRequest})
			require.NoError(t, err)
			completion, err := plugin.Engine.Call(t.Context(), "extractUsageOnComplete", map[string]any{"model": testCase.reservationModel}, map[string]any{"status": "SUCCESS"}, testCase.completion)
			require.NoError(t, err)

			var gotReservation, gotCompletion map[string]any
			encoded, err := common.Marshal(reservation)
			require.NoError(t, err)
			require.NoError(t, common.Unmarshal(encoded, &gotReservation))
			encoded, err = common.Marshal(completion)
			require.NoError(t, err)
			require.NoError(t, common.Unmarshal(encoded, &gotCompletion))
			assert.Equal(t, testCase.wantReservation, gotReservation)
			assert.Equal(t, testCase.wantCompletion, gotCompletion)
		})
	}
}

// Large boundary strings belong here instead of making the shared JSON fixture unreadable.
func TestAPIMartGPT26CharacterBoundaries(t *testing.T) {
	source, err := os.ReadFile("local/apimart/plugin.js")
	require.NoError(t, err)
	for _, model := range []string{"gpt-image-2.6-flare-am", "gpt-image-2.6-sunburst-am"} {
		t.Run(model, func(t *testing.T) {
			cases := []any{}
			for _, tc := range []struct {
				name      string
				fields    map[string]any
				wantError string
			}{
				{"unicode prompt at limit", map[string]any{"prompt": strings.Repeat("😀", 32000)}, ""},
				{"unicode prompt over limit", map[string]any{"prompt": strings.Repeat("😀", 32001)}, "prompt must contain 1 to 32000 characters"},
				{"unicode safety at limit", map[string]any{"safety_identifier": strings.Repeat("界", 128)}, ""},
				{"unicode safety over limit", map[string]any{"safety_identifier": strings.Repeat("界", 129)}, "safety_identifier must be a string of at most 128 characters"},
			} {
				request := map[string]any{"model": model, "prompt": "test", "size": "1:1", "quality": "low"}
				for key, value := range tc.fields {
					request[key] = value
				}
				fixtureCase := map[string]any{"name": tc.name, "hook": "native", "member": "decodeImageGeneration", "args": []any{map[string]any{"body": map[string]any{"kind": "json", "value": request}}}}
				if tc.wantError != "" {
					fixtureCase["expectedError"] = tc.wantError
				} else {
					normalized := map[string]any{"model": model, "prompt": "test", "n": 1, "resolution": "1k", "quality": "low", "output_format": "png", "moderation": "low", "size": "1:1"}
					for key, value := range tc.fields {
						normalized[key] = value
					}
					fixtureCase["expected"] = map[string]any{"kind": "submit", "model": model, "action": "image_generation", "requestBody": normalized}
				}
				cases = append(cases, fixtureCase)
			}
			fixture, err := common.Marshal(map[string]any{"cases": cases})
			require.NoError(t, err)
			report, err := jsplugin.ReplayFixture(t.Context(), string(source), fixture)
			require.NoError(t, err)
			assert.Equal(t, report.Total, report.Passed)
		})
	}
}

func TestAPIMartMuseReferenceByteBoundaries(t *testing.T) {
	source, err := os.ReadFile("local/apimart-video/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	const maxBytes = 11 * 1024 * 1024
	for _, tc := range []struct {
		name   string
		sizes  []int
		reject bool
	}{
		{"single reference at total limit", []int{maxBytes}, false},
		{"single reference over total limit", []int{maxBytes + 1}, true},
		{"two references at total limit", []int{maxBytes / 2, maxBytes / 2}, false},
		{"two individually valid references exceed total", []int{maxBytes / 2, maxBytes/2 + 1}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			images := make([]any, 0, len(tc.sizes))
			for i, size := range tc.sizes {
				encoded := strings.Repeat("YWFh", size/3)
				switch size % 3 {
				case 1:
					encoded += "YQ=="
				case 2:
					encoded += "YWE="
				}
				if i == 0 {
					encoded = "data:image/png;base64," + encoded
				}
				images = append(images, encoded)
			}
			value, callErr := plugin.Engine.CallMember(t.Context(), "native", "decodeVideoGeneration", map[string]any{
				"body": map[string]any{"kind": "json", "value": map[string]any{"model": "muse-video-ext-am", "prompt": "waves", "image_urls": images}},
			})
			if tc.reject {
				require.ErrorContains(t, callErr, "total raw bytes exceeds 11 MiB")
				return
			}
			require.NoError(t, callErr)
			intent, ok := value.(map[string]any)
			require.True(t, ok)
			body, ok := intent["requestBody"].(map[string]any)
			require.True(t, ok)
			assert.Equal(t, images, body["image_urls"])
		})
	}
}

// Keep large reference payloads out of the shared JSON fixture.
func TestAPIMartGPT26ExtReferenceByteBoundaries(t *testing.T) {
	source, err := os.ReadFile("local/apimart/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	const maxBytes = 20 * 1024 * 1024
	for _, size := range []int{maxBytes, maxBytes + 1} {
		t.Run(fmt.Sprint(size), func(t *testing.T) {
			encoded := strings.Repeat("YWFh", size/3)
			switch size % 3 {
			case 1:
				encoded += "YQ=="
			case 2:
				encoded += "YWE="
			}
			value, callErr := plugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
				"body": map[string]any{"kind": "json", "value": map[string]any{
					"model": "gpt-image-2.6-ext-am", "prompt": "test", "image_urls": []any{"data:image/png;base64," + encoded},
				}},
			})
			if size > maxBytes {
				require.ErrorContains(t, callErr, "each reference image must not exceed 20 MB")
				return
			}
			require.NoError(t, callErr)
			intent, ok := value.(map[string]any)
			require.True(t, ok)
			assert.Equal(t, "submit", intent["kind"])
		})
	}
}

func TestAllLocalPluginsStudioCatalogAndEnvelope(t *testing.T) {
	for _, tc := range []struct {
		dir            string
		key            string
		sampleModel    string
		submitEnvelope map[string]any
		wantOriginID   string
	}{
		{
			dir:         "apimart",
			key:         "am-image",
			sampleModel: "gpt-image-2.6-flare-am",
			submitEnvelope: map[string]any{
				"model":  "gpt-image-2.6-flare-am",
				"prompt": "a red fox",
				"params": map[string]any{"size": "1:1", "quality": "low"},
			},
		},
		{
			dir:         "apimart-midjourney",
			key:         "am-midjourney",
			sampleModel: "midjourney-am",
			submitEnvelope: map[string]any{
				"model":      "midjourney-am",
				"capability": "text_to_image",
				"prompt":     "cyberpunk skyline",
			},
		},
		{
			dir:         "apimart-suno",
			key:         "am-suno",
			sampleModel: "suno-am",
			submitEnvelope: map[string]any{
				"model":      "suno-am",
				"capability": "generation",
				"prompt":     "upbeat synthwave track",
				"params":     map[string]any{"version": "v6"},
			},
		},
		{
			dir:         "apimart-flow-music",
			key:         "am-flow-music",
			sampleModel: "flowmusic-am",
			submitEnvelope: map[string]any{
				"model":      "flowmusic-am",
				"capability": "generate",
				"prompt":     "calm piano",
			},
		},
		{
			dir:         "apimart-video",
			key:         "am-video",
			sampleModel: "seedance-2.5-am",
			submitEnvelope: map[string]any{
				"model":          "seedance-2.5-am",
				"origin_task_id": "task_draft_am_1",
				"params":         map[string]any{"resolution": "1080p"},
			},
			wantOriginID: "task_draft_am_1",
		},
		{
			dir:         "seedance-hub",
			key:         "seedance-hub",
			sampleModel: "doubao-seedance-2-5-hub",
			submitEnvelope: map[string]any{
				"model":          "doubao-seedance-2-5-hub",
				"origin_task_id": "task_draft_hub_1",
			},
			wantOriginID: "task_draft_hub_1",
		},
		{
			dir:         "seedance-hx",
			key:         "seedance-hx",
			sampleModel: "doubao-seedance-2-5-hx",
			submitEnvelope: map[string]any{
				"model":          "doubao-seedance-2-5-hx",
				"origin_task_id": "task_draft_hx_1",
			},
			wantOriginID: "task_draft_hx_1",
		},
		{
			dir:         "seedance-sea",
			key:         "seedance-sea",
			sampleModel: "doubao-seedance-2-5-sea",
			submitEnvelope: map[string]any{
				"model":          "doubao-seedance-2-5-sea",
				"origin_task_id": "task_draft_sea_1",
			},
			wantOriginID: "task_draft_sea_1",
		},
	} {
		t.Run(tc.dir, func(t *testing.T) {
			source, err := os.ReadFile("local/" + tc.dir + "/plugin.js")
			require.NoError(t, err)
			fixture, err := os.ReadFile("local/" + tc.dir + "/" + tc.dir + ".fixture.json")
			require.NoError(t, err)
			report, err := jsplugin.ReplayFixture(t.Context(), string(source), fixture)
			require.NoError(t, err)
			assert.Equal(t, report.Total, report.Passed)

			registry := jsplugin.NewRegistry()
			plugin, err := registry.Register(string(source), jsplugin.Options{})
			require.NoError(t, err)
			assert.Equal(t, tc.key, plugin.Meta.Key)
			assert.True(t, plugin.Engine.HasExport("studioCatalog"))

			exported, err := plugin.Engine.Export(t.Context(), "studioCatalog")
			require.NoError(t, err)
			catalogMap, ok := exported.(map[string]any)
			require.True(t, ok)
			models, ok := catalogMap["models"].([]any)
			require.True(t, ok)
			assert.Len(t, models, len(plugin.Meta.Models))

			submitBinding, ok := registry.Generation().LookupDeclaredRoute("POST", "/studio/v1/tasks")
			require.True(t, ok)
			assert.Equal(t, "decodeStudioSubmit", submitBinding.Route.Decode)
			assert.Equal(t, "renderStudioSubmitted", submitBinding.Route.Render)
			assert.NotEmpty(t, submitBinding.Route.Models)

			queryBinding, ok := registry.Generation().LookupDeclaredRoute("GET", "/studio/v1/tasks/:task_id")
			require.True(t, ok)
			assert.Equal(t, "renderStudioTask", queryBinding.Route.Render)

			decoded, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
				"body": map[string]any{"kind": "json", "value": tc.submitEnvelope},
			})
			require.NoError(t, err)
			intent, ok := decoded.(map[string]any)
			require.True(t, ok)
			assert.Equal(t, "submit", intent["kind"])
			assert.Equal(t, tc.sampleModel, intent["model"])
			if tc.wantOriginID != "" {
				assert.Equal(t, []any{tc.wantOriginID}, intent["originTaskIds"])
			}

			submitted, err := plugin.Engine.CallMember(t.Context(), "native", "renderStudioSubmitted", map[string]any{}, map[string]any{
				"task_id": "t_1", "status": "SUBMITTED", "progress": "",
			})
			require.NoError(t, err)
			subMap, ok := submitted.(map[string]any)
			require.True(t, ok)
			assert.Equal(t, "t_1", subMap["task_id"])
			assert.Equal(t, "SUBMITTED", subMap["status"])
			assert.Nil(t, subMap["error"])

			failed, err := plugin.Engine.CallMember(t.Context(), "native", "renderStudioTask", map[string]any{}, map[string]any{
				"task_id": "t_1", "status": "FAILURE", "progress": "100%", "fail_reason": "boom",
			})
			require.NoError(t, err)
			failMap, ok := failed.(map[string]any)
			require.True(t, ok)
			assert.Equal(t, "FAILURE", failMap["status"])
			assert.NotNil(t, failMap["error"])
		})
	}

	t.Run("rh-audio studio capability and audios input mapping", func(t *testing.T) {
		source, err := os.ReadFile("tasks/rh-audio/plugin.js")
		require.NoError(t, err)
		plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{Key: "rh-audio"})
		require.NoError(t, err)

		// mureka-v9: instrumental_music -> mode="instrumental"
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "mureka-ai/mureka-v9",
				"capability": "instrumental_music",
				"prompt":     "ambient piano",
			}},
		})
		require.NoError(t, err)
		intent := res.(map[string]any)
		body := intent["requestBody"].(map[string]any)
		assert.Equal(t, "instrumental", body["mode"])

		// mureka-v9: custom_music -> mode="song"
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "mureka-ai/mureka-v9",
				"capability": "custom_music",
				"prompt":     "summer pop",
				"params":     map[string]any{"lyrics": "[Verse] hello"},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "song", body["mode"])

		// doubao-seed-audio-1.0: inputs.audios[0].url -> audio_url, stray reference_audio ignored
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.0",
				"prompt": "你好世界",
				"inputs": map[string]any{
					"audios": []any{map[string]any{"url": "https://cdn.example/ref.mp3"}},
				},
				"params": map[string]any{
					"speech_rate":     0,
					"reference_audio": "https://cdn.example/stray.mp3",
				},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/ref.mp3", body["audio_url"])
		assert.NotContains(t, body, "reference_audio")

		// doubao-seed-audio-1.0: inputs.audios[0].url alone -> audio_url
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.0",
				"prompt": "你好世界",
				"inputs": map[string]any{
					"audios": []any{map[string]any{"url": "https://cdn.example/ref.mp3"}},
				},
				"params": map[string]any{"speech_rate": 0},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/ref.mp3", body["audio_url"])
	})

	t.Run("rh-tools stem-song accepts plural inputs.audios", func(t *testing.T) {
		source, err := os.ReadFile("tasks/rh-tools/plugin.js")
		require.NoError(t, err)
		plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{Key: "rh-tools"})
		require.NoError(t, err)

		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "mureka-ai/stem-song",
				"inputs": map[string]any{"audios": []any{map[string]any{"url": "https://cdn.example/song.mp3"}}},
				"params": map[string]any{"rh_model": "audio-separation-1"},
			}},
		})
		require.NoError(t, err)
		body := res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/song.mp3", body["url"])
		assert.Equal(t, "audio-separation-1", body["rh_model"])
	})

	t.Run("am-midjourney strips canvas params and appends --ar", func(t *testing.T) {
		source, err := os.ReadFile("local/apimart-midjourney/plugin.js")
		require.NoError(t, err)
		plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
		require.NoError(t, err)

		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "midjourney-am",
				"capability": "text_to_image",
				"prompt":     "cyberpunk cat",
				"params": map[string]any{
					"resolution":    "default",
					"size":          "16:9",
					"quality":       "high",
					"n":             1,
					"output_format": "png",
					"mode":          "fast",
				},
			}},
		})
		require.NoError(t, err)
		intent := res.(map[string]any)
		assert.Equal(t, "imagine", intent["action"])
		body := intent["requestBody"].(map[string]any)
		assert.Equal(t, "cyberpunk cat --ar 16:9", body["prompt"])
		assert.Equal(t, "fast", body["speed"])
		for _, forbidden := range []string{"resolution", "size", "quality", "n", "output_format", "mode", "aspect_ratio"} {
			assert.NotContains(t, body, forbidden)
		}
	})

	t.Run("am-suno and am-flow-music accept standard music_generation capability", func(t *testing.T) {
		sunoSrc, err := os.ReadFile("local/apimart-suno/plugin.js")
		require.NoError(t, err)
		sunoPlugin, err := jsplugin.NewRegistry().Register(string(sunoSrc), jsplugin.Options{})
		require.NoError(t, err)
		sunoRes, err := sunoPlugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "suno-am",
				"capability": "music_generation",
				"prompt":     "lo-fi chill beats",
			}},
		})
		require.NoError(t, err)
		assert.Equal(t, "generation", sunoRes.(map[string]any)["action"])

		flowSrc, err := os.ReadFile("local/apimart-flow-music/plugin.js")
		require.NoError(t, err)
		flowPlugin, err := jsplugin.NewRegistry().Register(string(flowSrc), jsplugin.Options{})
		require.NoError(t, err)
		flowRes, err := flowPlugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "flowmusic-am",
				"capability": "music_generation",
				"prompt":     "ambient piano",
			}},
		})
		require.NoError(t, err)
		assert.Equal(t, "generate", flowRes.(map[string]any)["action"])
	})
}
