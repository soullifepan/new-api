package plugins

import (
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestBuiltInRunningHubPluginFixturesAndUsageBounds(t *testing.T) {
	for _, key := range []string{"el-tools", "rh-audio", "rh-tools"} {
		t.Run(key+" fixture", func(t *testing.T) {
			source, err := Source(key)
			require.NoError(t, err)
			fixture, err := taskPlugins.ReadFile("tasks/" + key + "/" + key + ".fixture.json")
			require.NoError(t, err)

			report, err := jsplugin.ReplayFixture(t.Context(), source, fixture)
			require.NoError(t, err)
			assert.Positive(t, report.Total)
			assert.Equal(t, report.Total, report.Passed)
		})
	}

	for _, testCase := range []struct {
		name      string
		key       string
		model     string
		request   map[string]any
		fact      string
		wantUsage float64
		wantError bool
	}{
		{
			name:  "seed audio maximum estimated reservation",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.0",
			request: map[string]any{
				"text_prompt": strings.Repeat("汉", 3000), "speaker": "voice-id", "speech_rate": -50,
			},
			wantUsage: 12,
		},
		{
			name:  "seed audio rejects text above maximum reservation bound",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.0",
			request: map[string]any{
				"text_prompt": strings.Repeat("汉", 3001), "speaker": "voice-id", "speech_rate": -50,
			},
			wantError: true,
		},
		{
			name:  "seed audio 1.5 audio-generation maximum estimated reservation",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.5/audio-generation",
			request: map[string]any{
				"prompt": strings.Repeat("汉", 5000), "speechRate": -50,
			},
			wantUsage: 6,
		},
		{
			name:  "seed audio 1.5 video-voice-over maximum duration reservation",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.5/video-voice-over",
			request: map[string]any{
				"prompt": "台词", "videoUrl": "https://media.example/video.mp4", "duration_seconds": 360,
			},
			wantUsage: 36,
		},
		{
			name:  "seed audio 1.5 video-voice-over rejects duration above 360s bound",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.5/video-voice-over",
			request: map[string]any{
				"prompt": "台词", "videoUrl": "https://media.example/video.mp4", "duration_seconds": 361,
			},
			wantError: true,
		},
		{
			name:  "seed audio 1.5 audio-separation maximum duration reservation",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.5/audio-separation",
			request: map[string]any{
				"prompt": "人声、背景音乐", "audioUrls": []string{"https://media.example/mix.mp3"}, "duration_seconds": 360,
			},
			wantUsage: 2.1,
		},
		{
			name:  "seed audio 1.5 video-dubbing maximum duration reservation",
			key:   "rh-audio",
			model: "bytedance/doubao-seed-audio-1.5/video-dubbing",
			request: map[string]any{
				"videoUrl": "https://media.example/video.mp4", "targetLanguage": "en", "duration_seconds": 360,
			},
			wantUsage: 24,
		},
		{
			name:      "mureka v9 song maximum count reservation",
			key:       "rh-audio",
			model:     "mureka-ai/mureka-v9",
			request:   map[string]any{"mode": "song", "lyrics": "[Verse] la", "n": 3},
			wantUsage: 1.02,
		},
		{
			name:      "mureka v9 instrumental rejects count above reservation bound",
			key:       "rh-audio",
			model:     "mureka-ai/mureka-v9",
			request:   map[string]any{"mode": "instrumental", "prompt": "piano", "n": "4"},
			wantError: true,
		},
		{
			name:  "upscaler maximum duration reservation",
			key:   "rh-tools",
			model: "rhart-video/video-upscaler",
			request: map[string]any{
				"videoUrl": "https://media.example/video.mp4", "targetResolution": "4k", "duration_seconds": 600,
			},
			wantUsage: 336,
		},
		{
			name:  "upscaler rejects duration above reservation bound",
			key:   "rh-tools",
			model: "rhart-video/video-upscaler",
			request: map[string]any{
				"videoUrl": "https://media.example/video.mp4", "targetResolution": "4k", "duration_seconds": 601,
			},
			wantError: true,
		},
		{
			name:  "dubbing v2 maximum duration reservation",
			key:   "el-tools",
			model: "elevenlabs/dubbing",
			request: map[string]any{
				"mediaUrl": "https://media.example/clip.mp4", "target_language": "zh",
				"dubbing_model": "dubbing_v2", "duration_seconds": 3600,
			},
			fact:      "upstream_usd",
			wantUsage: 132,
		},
		{
			name:  "dubbing rejects duration above reservation bound",
			key:   "el-tools",
			model: "elevenlabs/dubbing",
			request: map[string]any{
				"mediaUrl": "https://media.example/clip.mp4", "target_language": "zh",
				"dubbing_model": "dubbing_v2", "duration_seconds": 3600.5,
			},
			wantError: true,
		},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			source, err := Source(testCase.key)
			require.NoError(t, err)
			plugin, err := jsplugin.NewRegistry().Register(source, jsplugin.Options{})
			require.NoError(t, err)

			usage, err := plugin.Engine.Call(t.Context(), "extractUsage", map[string]any{
				"model": testCase.model, "upstreamModel": testCase.model, "requestBody": testCase.request,
			})
			if testCase.wantError {
				require.Error(t, err)
				return
			}
			require.NoError(t, err)

			encoded, err := common.Marshal(usage)
			require.NoError(t, err)
			var facts map[string]float64
			require.NoError(t, common.Unmarshal(encoded, &facts))
			fact := testCase.fact
			if fact == "" {
				fact = "upstream_cny"
			}
			assert.InDelta(t, testCase.wantUsage, facts[fact], 0.000001)
		})
	}
}
