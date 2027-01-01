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
	const maxBytes = 100 * 1024 * 1024
	for _, tc := range []struct {
		name   string
		sizes  []int
		reject bool
	}{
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
				require.ErrorContains(t, callErr, "total raw bytes exceeds 100 MiB")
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

		// doubao-seed-audio-1.5/audio-generation: prompt + inputs.audios -> audioUrls
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.5/audio-generation",
				"prompt": "雨夜雷声与钢琴",
				"inputs": map[string]any{
					"audios": []any{
						map[string]any{"url": "https://cdn.example/ref1.mp3"},
						map[string]any{"url": "https://cdn.example/ref2.wav"},
					},
				},
				"params": map[string]any{"outputFormat": "wav", "sampleRate": "44100", "speechRate": 0},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "雨夜雷声与钢琴", body["prompt"])
		assert.Equal(t, []any{"https://cdn.example/ref1.mp3", "https://cdn.example/ref2.wav"}, body["audioUrls"])

		// doubao-seed-audio-1.5/video-voice-over: inputs.videos[0] -> videoUrl + duration_seconds, inputs.audios -> audioUrls
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.5/video-voice-over",
				"prompt": "角色A：你好。",
				"inputs": map[string]any{
					"videos": []any{map[string]any{"url": "https://cdn.example/v.mp4", "duration_seconds": 15}},
					"audios": []any{map[string]any{"url": "https://cdn.example/vref.mp3"}},
				},
			}},
		})
		require.NoError(t, err)
		intent = res.(map[string]any)
		assert.Equal(t, "video_voice_over", intent["action"])
		body = intent["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/v.mp4", body["videoUrl"])
		assert.Equal(t, []any{"https://cdn.example/vref.mp3"}, body["audioUrls"])
		assert.EqualValues(t, 15, body["duration_seconds"])

		// doubao-seed-audio-1.5/audio-separation: inputs.audios[0] -> audioUrls + duration_seconds
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.5/audio-separation",
				"prompt": "人声、音效、背景音乐",
				"inputs": map[string]any{
					"audios": []any{map[string]any{"url": "https://cdn.example/mix.mp3", "duration_seconds": 30}},
				},
				"params": map[string]any{"outputFormat": "mp3"},
			}},
		})
		require.NoError(t, err)
		intent = res.(map[string]any)
		assert.Equal(t, "stem_separation", intent["action"])
		body = intent["requestBody"].(map[string]any)
		assert.Equal(t, []any{"https://cdn.example/mix.mp3"}, body["audioUrls"])
		assert.EqualValues(t, 30, body["duration_seconds"])
		assert.Equal(t, "人声、音效、背景音乐", body["prompt"])

		// doubao-seed-audio-1.5/audio-separation: accepts prompt via params.prompt (media tool convention)
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "bytedance/doubao-seed-audio-1.5/audio-separation",
				"inputs": map[string]any{
					"audios": []any{map[string]any{"url": "https://cdn.example/mix.mp3", "duration_seconds": 30}},
				},
				"params": map[string]any{"prompt": "提取人声", "outputFormat": "wav", "sampleRate": "44100"},
			}},
		})
		require.NoError(t, err)
		intent = res.(map[string]any)
		assert.Equal(t, "stem_separation", intent["action"])
		body = intent["requestBody"].(map[string]any)
		assert.Equal(t, "提取人声", body["prompt"])
		assert.Equal(t, []any{"https://cdn.example/mix.mp3"}, body["audioUrls"])
		assert.EqualValues(t, 30, body["duration_seconds"])

		// doubao-seed-audio-1.5/video-dubbing: ignores prompt, maps inputs.videos[0] -> videoUrl + duration_seconds
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "bytedance/doubao-seed-audio-1.5/video-dubbing",
				"prompt": "should be ignored",
				"inputs": map[string]any{
					"videos": []any{map[string]any{"url": "https://cdn.example/src.mp4", "duration_seconds": 45}},
				},
				"params": map[string]any{"targetLanguage": "ja", "dialogueEnhancement": "high"},
			}},
		})
		require.NoError(t, err)
		intent = res.(map[string]any)
		assert.Equal(t, "dubbing", intent["action"])
		body = intent["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/src.mp4", body["videoUrl"])
		assert.Equal(t, "ja", body["targetLanguage"])
		assert.Equal(t, "high", body["dialogueEnhancement"])
		assert.NotContains(t, body, "prompt")
		assert.EqualValues(t, 45, body["duration_seconds"])

		// minimax/voice-clone: full Studio pipeline (decodeStudioSubmit -> extractUsage -> buildSubmitRequest -> parseSubmitResponse)
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "minimax/voice-clone",
				"capability": "voice_clone",
				"prompt":     "hello world transcript",
				"inputs": map[string]any{
					"audios": []any{map[string]any{"url": "https://cdn.example/ref.wav", "role": "reference"}},
				},
				"params": map[string]any{
					"voice_id":             "VoiceDemo_01",
					"clone_model":          "speech-2.6-hd",
					"accuracy":             0.8,
					"noise_reduction":      true,
					"volume_normalization": false,
				},
			}},
		})
		require.NoError(t, err)
		intent = res.(map[string]any)
		body = intent["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/ref.wav", body["audio_url"])
		assert.Equal(t, "VoiceDemo_01", body["voice_id"])
		assert.Equal(t, "hello world transcript", body["reference_text"])
		assert.Equal(t, "speech-2.6-hd", body["clone_model"])
		assert.NotContains(t, body, "audio")

		usageRes, err := plugin.Engine.Call(t.Context(), "extractUsage", map[string]any{
			"model":        "minimax/voice-clone",
			"requestBody":  body,
			"usagePurpose": "facts",
		})
		require.NoError(t, err)
		assert.EqualValues(t, 3.12, usageRes.(map[string]any)["upstream_cny"])

		submitRes, err := plugin.Engine.Call(t.Context(), "buildSubmitRequest", map[string]any{
			"model":         "minimax/voice-clone",
			"upstreamModel": "minimax/voice-clone",
			"baseUrl":       "https://www.runninghub.cn",
			"apiKey":        "fixture-key",
			"requestBody":   body,
		})
		require.NoError(t, err)
		submitBody := submitRes.(map[string]any)["body"].(map[string]any)
		assert.Equal(t, "https://cdn.example/ref.wav", submitBody["audio"])
		assert.Equal(t, "VoiceDemo_01", submitBody["custom_voice_id"])
		assert.Equal(t, "hello world transcript", submitBody["text"])
		assert.Equal(t, "speech-2.6-hd", submitBody["model"])
		assert.EqualValues(t, 0.8, submitBody["accuracy"])
		assert.Equal(t, true, submitBody["need_noise_reduction"])
		assert.Equal(t, false, submitBody["need_volume_normalization"])

		parsedSubmit, err := plugin.Engine.Call(t.Context(), "parseSubmitResponse", map[string]any{
			"model":         "minimax/voice-clone",
			"upstreamModel": "minimax/voice-clone",
			"requestBody":   body,
		}, map[string]any{
			"status":  200,
			"headers": map[string]any{},
			"body":    map[string]any{"taskId": "rh-clone-99", "status": "QUEUED"},
		})
		require.NoError(t, err)
		parsedData := parsedSubmit.(map[string]any)["taskData"].(map[string]any)
		assert.Equal(t, "VoiceDemo_01", parsedData["custom_voice_id"])

		// minimax/speech-2.8-hd: ensure Studio decode -> buildSubmitRequest stays intact
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "minimax/speech-2.8-hd",
				"capability": "tts",
				"prompt":     "你好世界",
				"params":     map[string]any{"voice_id": "VoiceDemo_01", "speed": 1.1},
			}},
		})
		require.NoError(t, err)
		ttsBody := res.(map[string]any)["requestBody"].(map[string]any)
		ttsSubmit, err := plugin.Engine.Call(t.Context(), "buildSubmitRequest", map[string]any{
			"model":         "minimax/speech-2.8-hd",
			"upstreamModel": "minimax/speech-2.8-hd",
			"baseUrl":       "https://www.runninghub.cn",
			"apiKey":        "fixture-key",
			"requestBody":   ttsBody,
		})
		require.NoError(t, err)
		assert.Equal(t, "你好世界", ttsSubmit.(map[string]any)["body"].(map[string]any)["text"])
		assert.Equal(t, "VoiceDemo_01", ttsSubmit.(map[string]any)["body"].(map[string]any)["voice_id"])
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

	t.Run("am-midjourney strips canvas params and forwards structured size or appends --ar", func(t *testing.T) {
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
					"aspect_ratio":  "16:9",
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
		for _, forbidden := range []string{"resolution", "quality", "n", "output_format", "mode", "aspect_ratio"} {
			assert.NotContains(t, body, forbidden)
		}

		resSize, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "midjourney-am",
				"capability": "text_to_image",
				"prompt":     "cyberpunk cat",
				"params": map[string]any{
					"size":    "16:9",
					"version": "9",
					"hd":      true,
				},
			}},
		})
		require.NoError(t, err)
		sizeBody := resSize.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "cyberpunk cat", sizeBody["prompt"])
		assert.Equal(t, "16:9", sizeBody["size"])
		assert.Equal(t, "9", sizeBody["version"])
		assert.Equal(t, true, sizeBody["hd"])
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

func TestAPIMartMagi2VideoDecodeBillingAndCatalog(t *testing.T) {
	source, err := os.ReadFile("local/apimart-video/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	assert.Equal(t, "0.5.25", plugin.Meta.Version)
	assert.Contains(t, plugin.Meta.Models, "magi-2-am")

	t.Run("decodeStudioSubmit covers text, frames, reference auto-switch, multimodal and validation", func(t *testing.T) {
		// 1. text_to_video defaults + seconds/audio aliases + seed -1 omitted
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "magi-2-am",
				"capability": "text_to_video",
				"prompt":     "a cinematic drone shot over snowy peaks",
				"params": map[string]any{
					"seconds":    10,
					"audio":      false,
					"seed":       -1,
					"nsfw_check": false,
				},
			}},
		})
		require.NoError(t, err)
		intent := res.(map[string]any)
		assert.Equal(t, "magi-2-am", intent["model"])
		body := intent["requestBody"].(map[string]any)
		assert.Equal(t, "1080p", body["resolution"])
		assert.EqualValues(t, 10, body["duration"])
		assert.Equal(t, "16:9", body["aspect_ratio"])
		assert.Equal(t, false, body["generate_audio"])
		assert.Equal(t, false, body["nsfw_check"])
		assert.NotContains(t, body, "seed")
		assert.NotContains(t, body, "seconds")
		assert.NotContains(t, body, "audio")

		// 2. image_to_video_frames: aspect_ratio "auto" omitted; 21:9 rejected in frame mode
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "magi-2-am",
				"capability": "image_to_video_frames",
				"prompt":     "smooth transition",
				"inputs": map[string]any{
					"first_frame": map[string]any{"url": "https://cdn.example/first.png"},
					"last_frame":  map[string]any{"url": "https://cdn.example/last.png"},
				},
				"params": map[string]any{
					"aspect_ratio": "auto",
					"seed":         0,
				},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/first.png", body["first_frame_image"])
		assert.Equal(t, "https://cdn.example/last.png", body["last_frame_image"])
		assert.NotContains(t, body, "aspect_ratio")
		assert.EqualValues(t, 0, body["seed"])

		_, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "magi-2-am",
				"capability": "image_to_video_frames",
				"prompt":     "wide frame",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/first.png"}},
				},
				"params": map[string]any{"aspect_ratio": "21:9"},
			}},
		})
		require.ErrorContains(t, err, "21:9 aspect_ratio is not supported in first/last-frame mode")

		// 3. image_to_video_reference with images only -> auto-sets omni_reference_task_type = "reference" and permits 21:9
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "magi-2-am",
				"capability": "image_to_video_reference",
				"prompt":     "character walking in rain",
				"inputs": map[string]any{
					"images": []any{
						map[string]any{"url": "https://cdn.example/ref1.png"},
						map[string]any{"url": "https://cdn.example/ref2.png"},
					},
				},
				"params": map[string]any{"aspect_ratio": "21:9"},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "reference", body["omni_reference_task_type"])
		assert.Equal(t, "21:9", body["aspect_ratio"])

		// 4. video_to_video / audio_to_video multimodal inputs
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "magi-2-am",
				"capability": "video_to_video",
				"prompt":     "restyle the scene",
				"inputs": map[string]any{
					"videos": []any{map[string]any{"url": "https://cdn.example/clip.mp4"}},
					"audios": []any{map[string]any{"url": "https://cdn.example/bgm.mp3"}},
				},
				"params": map[string]any{"duration": 12},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, []any{"https://cdn.example/clip.mp4"}, body["video_urls"])
		assert.Equal(t, []any{"https://cdn.example/bgm.mp3"}, body["audio_urls"])
		assert.EqualValues(t, 12, body["duration"])

		// 5. Validation errors (duration out of range, unsupported resolution, prompt > 15000)
		_, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "magi-2-am", "prompt": "short", "params": map[string]any{"duration": 3},
			}},
		})
		require.ErrorContains(t, err, "duration must be an integer between 4 and 30")

		_, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "magi-2-am", "prompt": "wrong res", "params": map[string]any{"resolution": "720p"},
			}},
		})
		require.ErrorContains(t, err, "unsupported resolution")

		_, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "magi-2-am", "prompt": strings.Repeat("a", 15001),
			}},
		})
		require.ErrorContains(t, err, "prompt must be at most 15000 characters")
	})

	t.Run("buildSubmitRequest maps magi-2-am to upstream magi-2", func(t *testing.T) {
		req, err := plugin.Engine.Call(t.Context(), "buildSubmitRequest", map[string]any{
			"model":   "magi-2-am",
			"baseUrl": "https://api.apimart.ai",
			"apiKey":  "sk-test",
			"requestBody": map[string]any{
				"model":  "magi-2-am",
				"prompt": "ocean waves at dusk",
			},
		})
		require.NoError(t, err)
		reqMap := req.(map[string]any)
		assert.Equal(t, "https://api.apimart.ai/v1/videos/generations", reqMap["url"])
		assert.Equal(t, "magi-2", reqMap["body"].(map[string]any)["model"])
	})

	t.Run("extractUsage reserves duration * 0.8 and extractUsageOnComplete settles from data.cost", func(t *testing.T) {
		for _, tc := range []struct {
			duration int
			want     float64
		}{
			{duration: 5, want: 4.0},
			{duration: 7, want: 5.6},
			{duration: 10, want: 8.0},
			{duration: 30, want: 24.0},
		} {
			reservation, err := plugin.Engine.Call(t.Context(), "extractUsage", map[string]any{
				"model": "magi-2-am",
				"requestBody": map[string]any{
					"model":    "magi-2-am",
					"prompt":   "sunset over mountains",
					"duration": tc.duration,
				},
			})
			require.NoError(t, err)
			resMap := reservation.(map[string]any)
			assert.InDelta(t, tc.want, resMap["upstream_credits"], 1e-8)
		}

		settled, err := plugin.Engine.Call(t.Context(), "extractUsageOnComplete",
			map[string]any{"model": "magi-2-am"},
			map[string]any{"status": "SUCCESS"},
			map[string]any{"code": 200, "data": map[string]any{"status": "completed", "cost": 0.4}},
		)
		require.NoError(t, err)
		assert.InDelta(t, 4.0, settled.(map[string]any)["upstream_credits"], 1e-8)

		settledBoth, err := plugin.Engine.Call(t.Context(), "extractUsageOnComplete",
			map[string]any{"model": "magi-2-am"},
			map[string]any{"status": "SUCCESS"},
			map[string]any{"code": 200, "data": map[string]any{"status": "completed", "cost": 0.8, "credits_cost": 8.0}},
		)
		require.NoError(t, err)
		assert.InDelta(t, 8.0, settledBoth.(map[string]any)["upstream_credits"], 1e-8)
	})

	t.Run("studioCatalog exports magi-2-am metadata and capability_input_slots", func(t *testing.T) {
		exported, err := plugin.Engine.Export(t.Context(), "studioCatalog")
		require.NoError(t, err)
		models := exported.(map[string]any)["models"].([]any)
		var magi2 map[string]any
		for _, item := range models {
			m := item.(map[string]any)
			if m["id"] == "magi-2-am" {
				magi2 = m
				break
			}
		}
		require.NotNil(t, magi2, "magi-2-am must be exported in studioCatalog")
		assert.Equal(t, map[string]any{"en-US": "MAGI-2", "zh-CN": "MAGI-2 视频"}, magi2["display_name"])
		assert.Equal(t, "sandai", magi2["brand_id"])
		assert.Equal(t, "Sand AI", magi2["brand_name"])
		assert.Equal(t, "video", magi2["kind"])
		assert.Equal(t, true, magi2["is_new"])
		slots := magi2["canvas_slots"].(map[string]any)["capability_input_slots"].(map[string]any)
		assert.Len(t, slots, 6)
		assert.Contains(t, slots, "image_audio_to_video")
		assert.Contains(t, slots, "audio_to_video")
	})
}

func TestAPIMartNewVideoModelsStudioAndBilling(t *testing.T) {
	source, err := os.ReadFile("local/apimart-video/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)

	expectedModels := []struct {
		publicID   string
		upstreamID string
		brandID    string
	}{
		{"muse-video-ext-am", "muse-video-ext", "muse"},
		{"muse-video-2-ext-am", "muse-video-2-ext", "muse"},
		{"seedance-2.6-am", "seedance-2-6", "bytedance"},
		{"seedance-2.6-flash-am", "seedance-2-6-flash", "bytedance"},
		{"pixverse-v7-am", "pixverse-v7", "pixverse"},
		{"kling-v4.5-preview-am", "kling-v4.5-preview", "kuaishou"},
		{"happywan-am", "happywan", "alibaba"},
		{"happywan-prime-am", "happywan-prime", "alibaba"},
	}

	exported, err := plugin.Engine.Export(t.Context(), "studioCatalog")
	require.NoError(t, err)
	catalogByID := map[string]map[string]any{}
	for _, item := range exported.(map[string]any)["models"].([]any) {
		m := item.(map[string]any)
		catalogByID[m["id"].(string)] = m
	}

	for _, tc := range expectedModels {
		assert.Contains(t, plugin.Meta.Models, tc.publicID)
		entry := catalogByID[tc.publicID]
		require.NotNil(t, entry, "studioCatalog missing %s", tc.publicID)
		assert.Equal(t, tc.brandID, entry["brand_id"])
		assert.Equal(t, true, entry["is_new"])

		req, err := plugin.Engine.Call(t.Context(), "buildSubmitRequest", map[string]any{
			"model":        tc.publicID,
			"baseUrl":      "https://api.apimart.ai",
			"apiKey":       "sk-test",
			"publicTaskId": "task_pub_1",
			"requestBody": map[string]any{
				"model":  tc.publicID,
				"prompt": "ocean waves at sunset",
			},
		})
		require.NoError(t, err, tc.publicID)
		reqBody := req.(map[string]any)["body"].(map[string]any)
		assert.Equal(t, tc.upstreamID, reqBody["model"], tc.publicID)
	}

	t.Run("studio envelope mappings for pixverse-v7, happywan, seedance-2.6, muse-2-ext", func(t *testing.T) {
		// PixVerse V7 fusion maps inputs.images/videos/audios to *_references
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "pixverse-v7-am",
				"capability": "image_to_video_reference",
				"prompt":     "keep subject and motion",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/a.png"}},
					"videos": []any{map[string]any{"url": "https://cdn.example/v.mp4"}},
					"audios": []any{map[string]any{"url": "https://cdn.example/a.mp3"}},
				},
				"params": map[string]any{"resolution": "2k", "duration": 10, "audio": true},
			}},
		})
		require.NoError(t, err)
		body := res.(map[string]any)["requestBody"].(map[string]any)
		assert.Len(t, body["image_references"], 1)
		assert.Len(t, body["video_references"], 1)
		assert.Len(t, body["audio_references"], 1)
		assert.NotContains(t, body, "image_urls")

		// HappyWan Studio first/last frame converts to image_with_roles
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "happywan-prime-am",
				"capability": "image_to_video_frames",
				"prompt":     "sunrise to dusk",
				"inputs": map[string]any{
					"first_frame": map[string]any{"url": "https://cdn.example/f.png"},
					"last_frame":  map[string]any{"url": "https://cdn.example/l.png"},
				},
				"params": map[string]any{"resolution": "720p", "duration": 5},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Len(t, body["image_with_roles"], 2)
		assert.NotContains(t, body, "first_frame_image")

		// HappyWan Studio image-only reference auto-sets generation_type + omni_reference_task_type
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "happywan-am",
				"capability": "image_to_video_reference",
				"prompt":     "character walking",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/ref.png"}},
				},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "reference", body["generation_type"])
		assert.Equal(t, "reference", body["omni_reference_task_type"])

		// Muse 2.0 Ext Studio origin_task_id maps to extend_from_task_id
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":          "muse-video-2-ext-am",
				"origin_task_id": "task_muse_origin_1",
				"prompt":         "continue shot",
				"params":         map[string]any{"generation_type": "extend", "duration": 6},
			}},
		})
		require.NoError(t, err)
		intent := res.(map[string]any)
		assert.Equal(t, []any{"task_muse_origin_1"}, intent["originTaskIds"])
		assert.Equal(t, "task_muse_origin_1", intent["requestBody"].(map[string]any)["extend_from_task_id"])

		// Seedance 2.6 Flash Studio first/last frame converts to image_with_roles and keeps adaptive size
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "seedance-2.6-flash-am",
				"capability": "image_to_video_frames",
				"prompt":     "smooth morph",
				"inputs": map[string]any{
					"first_frame": map[string]any{"url": "https://cdn.example/f.png"},
					"last_frame":  map[string]any{"url": "https://cdn.example/l.png"},
				},
				"params": map[string]any{"resolution": "480p", "duration": 5},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Len(t, body["image_with_roles"], 2)
		assert.Equal(t, "adaptive", body["size"])
		assert.NotContains(t, body, "first_frame_image")

		flashCatalog := catalogByID["seedance-2.6-flash-am"]
		assert.Equal(t, map[string]any{"en-US": "Seedance 2.6 Flash", "zh-CN": "Seedance 2.6 Flash"}, flashCatalog["display_name"])
		assert.Empty(t, flashCatalog["rules"])
	})
}

func TestAPIMartImageNewModelsStudioAndBoundaries(t *testing.T) {
	source, err := os.ReadFile("local/apimart/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	assert.Equal(t, "0.14.1", plugin.Meta.Version)

	newModels := []string{
		"nano-banana-3-am",
		"nano-banana-3-ext-am",
		"seedream-5-5-am",
		"muse-image-2-ext-am",
		"flux-3-image-am",
		"flux-3-image-klein-am",
		"qwen-image-3.0-am",
		"qwen-image-3.0-pro-am",
	}
	for _, m := range newModels {
		assert.Contains(t, plugin.Meta.Models, m)
	}

	t.Run("decodeStudioSubmit for Seedream 5.5 4K and layer decomposition", func(t *testing.T) {
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "seedream-5-5-am",
				"prompt": "misty mountain lake",
				"params": map[string]any{"size": "16:9", "resolution": "4K", "output_format": "png"},
			}},
		})
		require.NoError(t, err)
		body := res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "3840x2160", body["size"])
		assert.NotContains(t, body, "resolution")

		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "seedream-5-5-am",
				"capability": "image_layer_decomposition",
				"inputs":     map[string]any{"images": []any{map[string]any{"url": "https://cdn.example/poster.png"}}},
				"params":     map[string]any{"background": "auto", "resolution": "1K", "layer_decomposition_options": map[string]any{"max_images": 8, "text_recognition": true}},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, true, body["layer_decomposition"])
		assert.Equal(t, "1k", body["size"])
		assert.NotContains(t, body, "background")
	})

	t.Run("decodeStudioSubmit for Nano Banana 3, Muse multimodal, FLUX 3, and Qwen 3.0", func(t *testing.T) {
		// Nano Banana 3 upscale capability
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "nano-banana-3-am",
				"capability": "image_upscale",
				"inputs":     map[string]any{"images": []any{map[string]any{"url": "https://cdn.example/lowres.png"}}},
				"params":     map[string]any{"size": "1:1", "resolution": "4K", "background": "auto", "thinking_level": "medium"},
			}},
		})
		require.NoError(t, err)
		body := res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "upscale", body["task"])
		assert.Equal(t, "4k", body["resolution"])
		assert.NotContains(t, body, "background")

		// Muse Image 2.0 Ext multimodal inputs
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "muse-image-2-ext-am",
				"prompt": "Use @File1 palette and @Audio1 theme",
				"inputs": map[string]any{
					"images":    []any{map[string]any{"url": "https://cdn.example/ref.png"}},
					"videos":    []any{map[string]any{"url": "https://cdn.example/ref.mp4"}},
					"audios":    []any{map[string]any{"url": "https://cdn.example/ref.mp3"}},
					"documents": []any{map[string]any{"url": "https://cdn.example/ref.pdf"}},
				},
				"params": map[string]any{"size": "16:9", "resolution": "2K", "language": ""},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "2k", body["resolution"])
		assert.Equal(t, []any{"https://cdn.example/ref.mp4"}, body["video_urls"])
		assert.Equal(t, []any{"https://cdn.example/ref.mp3"}, body["audio_urls"])
		assert.Equal(t, []any{"https://cdn.example/ref.pdf"}, body["document_urls"])

		// FLUX 3 Image Klein
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "flux-3-image-klein-am",
				"prompt": "fox in snow",
				"params": map[string]any{"size": "3:2", "resolution": "2K", "seed": 7, "steps": 10, "output_format": "png"},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "3:2", body["aspect_ratio"])
		assert.Equal(t, "2k", body["resolution"])
		assert.EqualValues(t, 7, body["seed"])

		// Qwen Image 3.0 Pro
		res, err = plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":  "qwen-image-3.0-pro-am",
				"prompt": "menu layout",
				"params": map[string]any{"size": "3:4", "resolution": "2K", "n": 2, "prompt_extend": true, "prompt_extend_mode": "agent", "negative_prompt": ""},
			}},
		})
		require.NoError(t, err)
		body = res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "agent", body["prompt_extend_mode"])
		assert.NotContains(t, body, "negative_prompt")
	})

	t.Run("renderStudioTask detects WebP and SVG mime types", func(t *testing.T) {
		res, err := plugin.Engine.CallMember(t.Context(), "native", "renderStudioTask", map[string]any{}, map[string]any{
			"task_id": "t_webp",
			"status":  "SUCCESS",
			"data": map[string]any{
				"code": 200,
				"data": map[string]any{
					"status": "completed",
					"result": map[string]any{
						"images": []any{
							map[string]any{"url": []any{"https://cdn.example/out.webp", "https://cdn.example/out.svg"}},
						},
					},
				},
			},
		})
		require.NoError(t, err)
		artifacts := res.(map[string]any)["artifacts"].([]any)
		require.Len(t, artifacts, 2)
		assert.Equal(t, "image/webp", artifacts[0].(map[string]any)["mime_type"])
		assert.Equal(t, "image/svg+xml", artifacts[1].(map[string]any)["mime_type"])
	})

	t.Run("muse-image-2-ext-am enforces 40 MiB non-image attachment byte limit", func(t *testing.T) {
		const maxNonImage = 40 * 1024 * 1024
		// 41943041 % 3 == 2, so add 2 bytes ("YWE=") to exceed 40 MiB by 1 byte.
		oversized := strings.Repeat("YWFh", (maxNonImage+1)/3) + "YWE="
		_, callErr := plugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":         "muse-image-2-ext-am",
				"prompt":        "poster from pdf",
				"document_urls": []any{"data:application/pdf;base64," + oversized},
			}},
		})
		require.ErrorContains(t, callErr, "non-image attachment exceeds 40 MiB")
	})
}

func TestAPIMartMidjourneyV9StudioAndBilling(t *testing.T) {
	source, err := os.ReadFile("local/apimart-midjourney/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	assert.Equal(t, "0.5.0", plugin.Meta.Version)

	exported, err := plugin.Engine.Export(t.Context(), "studioCatalog")
	require.NoError(t, err)
	models := exported.(map[string]any)["models"].([]any)
	require.Len(t, models, 1)
	mj := models[0].(map[string]any)
	paramByKey := map[string]map[string]any{}
	for _, rawParam := range mj["parameters"].([]any) {
		p := rawParam.(map[string]any)
		paramByKey[p["key"].(string)] = p
	}
	require.Contains(t, paramByKey, "version")
	assert.Contains(t, paramByKey["version"]["options"], "9")
	require.Contains(t, paramByKey, "hd")
	assert.Equal(t, false, paramByKey["hd"]["default"])
	require.Contains(t, paramByKey, "thinking")
	assert.Equal(t, false, paramByKey["thinking"]["default"])

	t.Run("V9 4-tier billing and 4K upscale billing", func(t *testing.T) {
		for _, tc := range []struct {
			name        string
			action      string
			requestBody map[string]any
			wantCredits float64
		}{
			{"v9-fast", "imagine", map[string]any{"prompt": "cranes", "version": "9"}, 0.5},
			{"v9-hd-fast", "imagine", map[string]any{"prompt": "cranes", "version": "9", "hd": true}, 1.0},
			{"v9-thinking-fast", "imagine", map[string]any{"prompt": "cranes", "thinking": true}, 1.25},
			{"v9-hd-thinking-fast", "imagine", map[string]any{"prompt": "cranes", "version": "9", "hd": true, "thinking": true}, 1.75},
			{"v9-4k-upscale", "upscale", map[string]any{"task_id": "t_pub_1", "custom_id": "MJ::JOB::upscale4::1::abc", "speed": "fast"}, 1.25},
		} {
			t.Run(tc.name, func(t *testing.T) {
				usage, err := plugin.Engine.Call(t.Context(), "extractUsage", map[string]any{
					"action":      tc.action,
					"requestBody": tc.requestBody,
				})
				require.NoError(t, err)
				assert.InDelta(t, tc.wantCredits, usage.(map[string]any)["documented_credits"], 1e-8)
			})
		}
	})

	t.Run("Studio V9 upscale 4K and fail-fast validation", func(t *testing.T) {
		res, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":          "midjourney-am",
				"capability":     "image_upscale",
				"origin_task_id": "task_v9_single",
				"params": map[string]any{
					"customId": "MJ::JOB::upscale4::1::xyz",
					"speed":    "fast",
				},
			}},
		})
		require.NoError(t, err)
		intent := res.(map[string]any)
		assert.Equal(t, "upscale", intent["action"])
		assert.Equal(t, []any{"task_v9_single"}, intent["originTaskIds"])
		body := intent["requestBody"].(map[string]any)
		assert.Equal(t, "MJ::JOB::upscale4::1::xyz", body["custom_id"])
		assert.NotContains(t, body, "customId")

		for _, bad := range []struct {
			name    string
			params  map[string]any
			prompt  string
			wantErr string
		}{
			{"v9 relax", map[string]any{"version": "9", "speed": "relax"}, "fox", "relax speed is not supported for Midjourney V9 imagine"},
			{"v9 niji", map[string]any{"version": "9", "niji": true}, "fox", "niji is not supported with Midjourney V9"},
			{"v9 draft", map[string]any{"version": "9", "draft": true}, "fox", "draft is not supported in Midjourney V9"},
			{"v9 hd bad ratio", map[string]any{"version": "9", "hd": true, "aspect_ratio": "5:1"}, "fox", "Midjourney V9 HD aspect ratio must be between 1:4 and 4:1"},
			{"conflicting version", map[string]any{"version": "9"}, "fox --v 7", "conflicting version in body (9) and prompt (7)"},
		} {
			t.Run(bad.name, func(t *testing.T) {
				_, err := plugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
					"body": map[string]any{"kind": "json", "value": map[string]any{
						"model":      "midjourney-am",
						"capability": "text_to_image",
						"prompt":     bad.prompt,
						"params":     bad.params,
					}},
				})
				require.ErrorContains(t, err, bad.wantErr)
			})
		}
	})
}

func TestAPIMartNanoBananaRegressions(t *testing.T) {
	imageSrc, err := os.ReadFile("local/apimart/plugin.js")
	require.NoError(t, err)
	imagePlugin, err := jsplugin.NewRegistry().Register(string(imageSrc), jsplugin.Options{})
	require.NoError(t, err)

	videoSrc, err := os.ReadFile("local/apimart-video/plugin.js")
	require.NoError(t, err)
	videoPlugin, err := jsplugin.NewRegistry().Register(string(videoSrc), jsplugin.Options{})
	require.NoError(t, err)

	t.Run("1. nano-banana-2-1-am rejects 0.5k instead of producing NaN credits while Lite still downgrades to 1k", func(t *testing.T) {
		_, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "nano-banana-2-1-am", "prompt": "cat", "resolution": "0.5k", "n": 2,
			}},
		})
		require.ErrorContains(t, err, "unsupported Nano Banana resolution")

		_, err = imagePlugin.Engine.Call(t.Context(), "extractUsage", map[string]any{
			"model":       "nano-banana-2-1-am",
			"requestBody": map[string]any{"model": "nano-banana-2-1-am", "prompt": "cat", "resolution": "0.5K", "n": 2},
		})
		require.ErrorContains(t, err, "unsupported Nano Banana resolution")

		for _, liteModel := range []string{"nano-banana-2-lite-am", "nano-banana-2-lite-ext-am"} {
			res, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
				"body": map[string]any{"kind": "json", "value": map[string]any{
					"model": liteModel, "prompt": "cat", "resolution": "0.5K", "n": 2,
				}},
			})
			require.NoError(t, err, liteModel)
			body := res.(map[string]any)["requestBody"].(map[string]any)
			assert.Equal(t, "1k", body["resolution"], liteModel)
		}
	})

	t.Run("2. nano-banana-2-ext-am and nano-banana-2-1-ext-am reject extreme ratios for non-1k resolutions", func(t *testing.T) {
		for _, model := range []string{"nano-banana-2-ext-am", "nano-banana-2-1-ext-am"} {
			for _, ratio := range []string{"1:4", "4:1", "1:8", "8:1"} {
				for _, res := range []string{"2K", "4K"} {
					_, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
						"body": map[string]any{"kind": "json", "value": map[string]any{
							"model": model, "prompt": "banner", "size": ratio, "resolution": res,
						}},
					})
					require.ErrorContains(t, err, "unsupported Nano Banana ratio for resolution", "%s %s %s", model, ratio, res)
				}
				okRes, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
					"body": map[string]any{"kind": "json", "value": map[string]any{
						"model": model, "prompt": "banner", "size": ratio, "resolution": "1K",
					}},
				})
				require.NoError(t, err, "%s %s 1K", model, ratio)
				body := okRes.(map[string]any)["requestBody"].(map[string]any)
				assert.Equal(t, ratio, body["size"])
				assert.Equal(t, "1k", body["resolution"])
			}
		}
		_, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeImageGeneration", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model": "nano-banana-2-ext-am", "prompt": "banner", "size": "8:1", "resolution": "0.5K",
			}},
		})
		require.ErrorContains(t, err, "unsupported Nano Banana ratio for resolution")
	})

	t.Run("3. nano-banana-3-am Studio image_inpainting cleans conflicting fields and enforces 1k/2k", func(t *testing.T) {
		res, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "nano-banana-3-am",
				"capability": "image_inpainting",
				"prompt":     "replace background with forest",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/src.png"}},
					"mask":   []any{map[string]any{"url": "https://cdn.example/mask.png"}},
				},
				"params": map[string]any{
					"size":                "1:1",
					"resolution":          "2K",
					"background":          "auto",
					"task":                "",
					"google_search":       false,
					"google_image_search": false,
				},
			}},
		})
		require.NoError(t, err)
		body := res.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, "https://cdn.example/mask.png", body["mask_url"])
		assert.Equal(t, "2k", body["resolution"])
		assert.NotContains(t, body, "size")
		assert.NotContains(t, body, "background")
		assert.NotContains(t, body, "task")
		assert.NotContains(t, body, "google_search")
		assert.NotContains(t, body, "google_image_search")

		// Masked editing rejects 4K/8K
		_, err = imagePlugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "nano-banana-3-am",
				"capability": "image_inpainting",
				"prompt":     "replace sky",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/src.png"}},
					"mask":   []any{map[string]any{"url": "https://cdn.example/mask.png"}},
				},
				"params": map[string]any{"size": "1:1", "resolution": "4K", "background": "auto"},
			}},
		})
		require.ErrorContains(t, err, "masked editing resolution must be 1k or 2k")

		// image_layer_decomposition cleans default background/task/search flags
		layerRes, err := imagePlugin.Engine.CallMember(t.Context(), "native", "decodeStudioSubmit", map[string]any{
			"body": map[string]any{"kind": "json", "value": map[string]any{
				"model":      "nano-banana-3-am",
				"capability": "image_layer_decomposition",
				"prompt":     "split foreground and background",
				"inputs": map[string]any{
					"images": []any{map[string]any{"url": "https://cdn.example/src.png"}},
				},
				"params": map[string]any{
					"size":                "16:9",
					"resolution":          "2K",
					"background":          "auto",
					"task":                "",
					"google_search":       false,
					"google_image_search": false,
				},
			}},
		})
		require.NoError(t, err)
		layerBody := layerRes.(map[string]any)["requestBody"].(map[string]any)
		assert.Equal(t, true, layerBody["layer_decomposition"])
		assert.Equal(t, "16:9", layerBody["size"])
		assert.NotContains(t, layerBody, "background")
		assert.NotContains(t, layerBody, "task")
		assert.NotContains(t, layerBody, "google_search")
		assert.NotContains(t, layerBody, "google_image_search")
	})

	t.Run("4. studioCatalog omits duplicate resolution_matrix axis fields and exposes NB3 slots/ratioField/rules", func(t *testing.T) {
		for _, tc := range []struct {
			name   string
			plugin *jsplugin.LoadedPlugin
		}{
			{"am-image", imagePlugin},
			{"am-video", videoPlugin},
		} {
			exported, err := tc.plugin.Engine.Export(t.Context(), "studioCatalog")
			require.NoError(t, err, tc.name)
			models := exported.(map[string]any)["models"].([]any)
			for _, rawModel := range models {
				m := rawModel.(map[string]any)
				rm, ok := m["resolution_matrix"].(map[string]any)
				if !ok {
					continue
				}
				axes, ok := rm["axes"].(map[string]any)
				if !ok {
					continue
				}
				axisFields := map[string]bool{}
				for _, rawAxis := range axes {
					if axis, ok := rawAxis.(map[string]any); ok {
						if field, ok := axis["api_field"].(string); ok && field != "" {
							axisFields[field] = true
						}
					}
				}
				params, _ := m["parameters"].([]any)
				for _, rawParam := range params {
					p := rawParam.(map[string]any)
					key := p["key"].(string)
					assert.False(t, axisFields[key], "%s model %s duplicates axis field %q in parameters", tc.name, m["id"], key)
				}
			}
		}

		// Verify NB3 input slots, NB3 Ext ratioField=aspect_ratio, and NB2/NB2.1 Ext extreme-ratio rules
		exported, err := imagePlugin.Engine.Export(t.Context(), "studioCatalog")
		require.NoError(t, err)
		byID := map[string]map[string]any{}
		for _, raw := range exported.(map[string]any)["models"].([]any) {
			m := raw.(map[string]any)
			byID[m["id"].(string)] = m
		}

		nb3 := byID["nano-banana-3-am"]
		nb3Slots := nb3["canvas_slots"].(map[string]any)["input_slots"].([]any)
		slotKeys := make([]string, 0, len(nb3Slots))
		for _, rawSlot := range nb3Slots {
			slotKeys = append(slotKeys, rawSlot.(map[string]any)["key"].(string))
		}
		assert.Contains(t, slotKeys, "images")
		assert.Contains(t, slotKeys, "videos")
		assert.Contains(t, slotKeys, "documents")

		nb3Ext := byID["nano-banana-3-ext-am"]
		nb3ExtAxes := nb3Ext["resolution_matrix"].(map[string]any)["axes"].(map[string]any)
		assert.Equal(t, "aspect_ratio", nb3ExtAxes["ratio_axis"].(map[string]any)["api_field"])
		assert.Equal(t, "aspect_ratio", nb3ExtAxes["aspect_ratio_axis"].(map[string]any)["api_field"])

		for _, extID := range []string{"nano-banana-2-ext-am", "nano-banana-2-1-ext-am"} {
			rules, ok := byID[extID]["rules"].([]any)
			require.True(t, ok, extID)
			assert.Len(t, rules, 4, "%s should expose 4 extreme-ratio 1K lock rules", extID)
		}
	})

	t.Run("5. all 6 Nano Banana Official models wait at 99% IN_PROGRESS until credits_cost or cost is settled", func(t *testing.T) {
		officialModels := []string{
			"nano-banana-am",
			"nano-banana-2-am",
			"nano-banana-pro-am",
			"nano-banana-2-lite-am",
			"nano-banana-2-1-am",
			"nano-banana-3-am",
		}
		for _, model := range officialModels {
			pendingRes, err := imagePlugin.Engine.Call(t.Context(), "parseTaskResult",
				map[string]any{"model": model},
				map[string]any{"code": 200, "data": map[string]any{
					"status": "completed",
					"result": map[string]any{"images": []any{map[string]any{"url": []any{"https://cdn.example/out.png"}}}},
				}},
			)
			require.NoError(t, err, model)
			assert.Equal(t, map[string]any{"status": "IN_PROGRESS", "progress": "99%", "reason": ""}, pendingRes, "%s without cost must stay IN_PROGRESS 99%%", model)

			nullRes, err := imagePlugin.Engine.Call(t.Context(), "parseTaskResult",
				map[string]any{"model": model},
				map[string]any{"code": 200, "data": map[string]any{
					"status":       "completed",
					"credits_cost": nil,
					"result":       map[string]any{"images": []any{map[string]any{"url": []any{"https://cdn.example/out.png"}}}},
				}},
			)
			require.NoError(t, err, model)
			assert.Equal(t, map[string]any{"status": "IN_PROGRESS", "progress": "99%", "reason": ""}, nullRes, "%s with null credits_cost must stay IN_PROGRESS 99%%", model)

			settledRes, err := imagePlugin.Engine.Call(t.Context(), "parseTaskResult",
				map[string]any{"model": model},
				map[string]any{"code": 200, "data": map[string]any{
					"status":       "completed",
					"credits_cost": 0.4,
					"result":       map[string]any{"images": []any{map[string]any{"url": []any{"https://cdn.example/out.png"}}}},
				}},
			)
			require.NoError(t, err, model)
			assert.Equal(t, map[string]any{"status": "SUCCESS", "progress": "100%", "reason": ""}, settledRes, "%s with settled credits_cost must complete", model)
		}
	})

	t.Run("6. providerImageURLs / listArtifacts supports string image.url", func(t *testing.T) {
		artifactsRes, err := imagePlugin.Engine.Call(t.Context(), "listArtifacts", map[string]any{
			"status": "SUCCESS",
			"data": map[string]any{
				"code": 200,
				"data": map[string]any{
					"status": "completed",
					"result": map[string]any{
						"images": []any{
							map[string]any{"url": "https://cdn.example/single.png"},
							map[string]any{"url": []any{"https://cdn.example/array.png"}},
						},
					},
				},
			},
		})
		require.NoError(t, err)
		artifacts := artifactsRes.([]any)
		require.Len(t, artifacts, 2)
		assert.Equal(t, "image", artifacts[0].(map[string]any)["type"])
		assert.Equal(t, "image", artifacts[1].(map[string]any)["type"])

		firstKey := artifacts[0].(map[string]any)["key"].(string)
		contentReq, err := imagePlugin.Engine.Call(t.Context(), "buildContentRequest", map[string]any{
			"artifactKey":   firstKey,
			"clientRequest": map[string]any{"method": "GET"},
			"data": map[string]any{
				"code": 200,
				"data": map[string]any{
					"status": "completed",
					"result": map[string]any{
						"images": []any{
							map[string]any{"url": "https://cdn.example/single.png"},
							map[string]any{"url": []any{"https://cdn.example/array.png"}},
						},
					},
				},
			},
		})
		require.NoError(t, err)
		assert.Equal(t, "https://cdn.example/single.png", contentReq.(map[string]any)["url"])
	})
}
