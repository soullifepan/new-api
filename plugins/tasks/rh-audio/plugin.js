// RunningHub Model API audio tasks. Each request normalizer accepts only fields
// published for that exact endpoint; there is no generic passthrough body.
const QWEN_MODEL = "qwen3-tts-flash";
const MINIMAX_TTS_MODEL = "minimax/speech-2.8-hd";
const MINIMAX_VOICE_CLONE_MODEL = "minimax/voice-clone";
const DOUBAO_TTS_MODEL = "bytedance/doubao-seed-tts-2.0";
const DOUBAO_SEED_AUDIO_MODEL = "bytedance/doubao-seed-audio-1.0";
const DOUBAO_SEED_AUDIO_15_GENERATION_MODEL = "bytedance/doubao-seed-audio-1.5/audio-generation";
const DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL = "bytedance/doubao-seed-audio-1.5/video-voice-over";
const DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL = "bytedance/doubao-seed-audio-1.5/audio-separation";
const DOUBAO_SEED_AUDIO_15_DUBBING_MODEL = "bytedance/doubao-seed-audio-1.5/video-dubbing";
const MUREKA_MODEL = "mureka-ai/mureka-v9";
const MUREKA_ENDPOINTS = {
  song: "mureka-ai/mureka-v9/generate-song",
  instrumental: "mureka-ai/mureka-v9/generate-bgm",
  lyrics: "mureka-ai/generate-lyrics",
};
const LYRICS_ACTION = "lyrics_generation";
const QWEN_TTS_CNY_PER_10000_BILLED_CHARACTERS = 0.8029;
const DOUBAO_TTS_CNY_PER_1000_CHARACTERS = 0.24;
const DOUBAO_SEED_AUDIO_CNY_PER_SECOND = 0.004;
// RunningHub public SKU pricing (2026-12-03), billed by duration(s) / 60 * CNY/min (max 6 min).
const DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS = 360;
const DOUBAO_SEED_AUDIO_15_GENERATION_CNY_PER_MINUTE = 1;
const DOUBAO_SEED_AUDIO_15_VOICE_OVER_CNY_PER_MINUTE = 6;
const DOUBAO_SEED_AUDIO_15_SEPARATION_CNY_PER_MINUTE = 0.35;
const DOUBAO_SEED_AUDIO_15_DUBBING_CNY_PER_MINUTE = 4;
const DOUBAO_SEED_AUDIO_15_OUTPUT_FORMATS = ["wav", "mp3", "pcm", "ogg_opus"];
const DOUBAO_SEED_AUDIO_15_SEPARATION_FORMATS = ["wav", "mp3"];
const DOUBAO_SEED_AUDIO_15_SAMPLE_RATES = ["8000", "16000", "24000", "32000", "44100", "48000"];
const DOUBAO_SEED_AUDIO_15_DUBBING_LANGUAGES = [
  "zh", "en", "ja", "ko", "de", "fr", "pt-BR", "th", "id", "vi",
  "ms", "fil", "it", "ru", "nl", "pl", "tr", "sv", "es-ES", "es-MX",
  "ar", "pt-PT", "fi", "da", "no", "cs", "hu", "el", "ro", "hi",
];
const DOUBAO_SEED_AUDIO_15_DIALOGUE_ENHANCEMENTS = ["off", "low", "medium", "high"];
const MINIMAX_TTS_CNY_PER_1000_CHARACTERS = 0.62;
const MINIMAX_VOICE_CLONE_CNY_PER_CALL = 3.12;
const MINIMAX_VOICE_CLONE_MODELS = ["speech-02-hd", "speech-02-turbo", "speech-2.6-hd", "speech-2.6-turbo"];
// The public list (public-2026-04-29) shows 0.28 for v9 songs, but RunningHub
// deducted 0.34 per track (n=1 0.34, n=2 0.68) and 0.09 per lyrics call
// (listed 0.06). Completion settles every mode on the actual deduction.
const MUREKA_V9_CNY_PER_SONG = 0.34;
const MUREKA_LYRICS_CNY_PER_CALL = 0.09;
const QWEN_TTS_LANGUAGES = ["Auto", "Chinese", "English", "German", "Italian", "Portuguese", "Spanish", "Japanese", "Korean", "French", "Russian"];
const DOUBAO_TTS_EXPLICIT_LANGUAGES = [
  "",
  "zh-cn",
  "en",
  "ja",
  "es-mx",
  "id",
  "pt-br",
  "pt",
  "ko",
  "de",
  "fr",
  "th",
  "vi",
  "ru",
  "fil",
  "ms",
  "ar",
];
const MINIMAX_TTS_EMOTIONS = new Set(["happy", "sad", "angry", "fearful", "disgusted", "surprised", "neutral"]);
const MAX_UPSTREAM_CREDITS = 2_147_483_647;
const PROFILES = {
  [QWEN_MODEL]: { endpoint: "alibaba/qwen3-tts-flash" },
  [MINIMAX_TTS_MODEL]: { endpoint: "rhart-audio/text-to-audio/speech-2.8-hd" },
  [MINIMAX_VOICE_CLONE_MODEL]: { endpoint: "rhart-audio/text-to-audio/voice-clone" },
  [DOUBAO_TTS_MODEL]: { endpoint: "bytedance/doubao-seed-tts-2.0" },
  [DOUBAO_SEED_AUDIO_MODEL]: { endpoint: "bytedance/doubao-seed-audio-1.0" },
  [DOUBAO_SEED_AUDIO_15_GENERATION_MODEL]: { endpoint: "bytedance/doubao-seed-audio-1.5/audio-generation" },
  [DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL]: { endpoint: "bytedance/doubao-seed-audio-1.5/video-voice-over" },
  [DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL]: { endpoint: "bytedance/doubao-seed-audio-1.5/audio-separation" },
  [DOUBAO_SEED_AUDIO_15_DUBBING_MODEL]: { endpoint: "bytedance/doubao-seed-audio-1.5/video-dubbing" },
  // The Mureka endpoint follows the request mode; see buildSubmitRequest.
  [MUREKA_MODEL]: { endpoint: "" },
};
const TTS_USAGE_SCHEMA = {
  upstream_cny: {
    type: "number",
    unit: "credit",
    description: { en: "Actual CNY cost unit price", zh: "实际人民币成本单价" },
  },
};

export const meta = {
  apiVersion: 1,
  key: "rh-audio",
  name: "Audio Generation",
  icon: "text:Audio",
  description: {
    en: "Audio generation tasks",
    zh: "音频生成任务",
  },
  version: "0.10.2",
  author: { name: "QuantumNous" },
  baseUrl: "https://www.runninghub.cn",
  models: Object.keys(PROFILES),
  fetchMode: "per_task",
  auth: "api_key",
  usageSchema: TTS_USAGE_SCHEMA,
  usageExamples: [{ label: "¥1 upstream cost", facts: { upstream_cny: 1 } }],
  usageProfiles: [
    {
      models: [QWEN_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "1,000 billed characters · estimate", facts: { upstream_cny: 0.08029 } },
        { label: "5,000 billed characters · estimate", facts: { upstream_cny: 0.40145 } },
        { label: "10,000 billed characters · estimate", facts: { upstream_cny: 0.8029 } },
      ],
    },
    {
      models: [DOUBAO_TTS_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "1,000 characters · estimate", facts: { upstream_cny: 0.24 } },
        { label: "5,000 characters · estimate", facts: { upstream_cny: 1.2 } },
        { label: "10,000 characters · estimate", facts: { upstream_cny: 2.4 } },
      ],
    },
    {
      models: [DOUBAO_SEED_AUDIO_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "10 seconds · estimate", facts: { upstream_cny: 0.04 } },
        { label: "30 seconds · estimate", facts: { upstream_cny: 0.12 } },
        { label: "60 seconds · estimate", facts: { upstream_cny: 0.24 } },
      ],
    },
    {
      models: [DOUBAO_SEED_AUDIO_15_GENERATION_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "30 seconds · estimate", facts: { upstream_cny: 0.5 } },
        { label: "60 seconds · estimate", facts: { upstream_cny: 1 } },
        { label: "360 seconds · estimate", facts: { upstream_cny: 6 } },
      ],
    },
    {
      models: [DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "10 seconds · estimate", facts: { upstream_cny: 1 } },
        { label: "60 seconds · estimate", facts: { upstream_cny: 6 } },
        { label: "360 seconds · estimate", facts: { upstream_cny: 36 } },
      ],
    },
    {
      models: [DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "60 seconds · estimate", facts: { upstream_cny: 0.35 } },
        { label: "180 seconds · estimate", facts: { upstream_cny: 1.05 } },
        { label: "360 seconds · estimate", facts: { upstream_cny: 2.1 } },
      ],
    },
    {
      models: [DOUBAO_SEED_AUDIO_15_DUBBING_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "15 seconds · estimate", facts: { upstream_cny: 1 } },
        { label: "60 seconds · estimate", facts: { upstream_cny: 4 } },
        { label: "360 seconds · estimate", facts: { upstream_cny: 24 } },
      ],
    },
    {
      models: [MINIMAX_TTS_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "1,000 characters · estimate", facts: { upstream_cny: 0.62 } },
        { label: "5,000 characters · estimate", facts: { upstream_cny: 3.1 } },
        { label: "10,000 characters · estimate", facts: { upstream_cny: 6.2 } },
      ],
    },
    {
      models: [MINIMAX_VOICE_CLONE_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [{ label: "Voice clone · estimate", facts: { upstream_cny: 3.12 } }],
    },
    {
      models: [MUREKA_MODEL],
      schema: TTS_USAGE_SCHEMA,
      examples: [
        { label: "Song · 1 track · estimate", facts: { upstream_cny: 0.34 } },
        { label: "Song · 3 tracks · estimate", facts: { upstream_cny: 1.02 } },
        { label: "Instrumental · 1 track · estimate", facts: { upstream_cny: 0.34 } },
        { label: "Instrumental · 3 tracks · estimate", facts: { upstream_cny: 1.02 } },
        { label: "Lyrics · estimate", facts: { upstream_cny: 0.09 } },
      ],
    },
  ],
  routes: [
    { method: "POST", path: "/studio/v1/tasks", type: "submit", models: Object.keys(PROFILES), decode: "decodeStudioSubmit", render: "renderStudioSubmitted" },
    { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderStudioTask" },
  ],
};

const QWEN_TTS_VOICES = [
  "Cherry", "Serena", "Ethan", "Chelsie", "Momo", "Vivian", "Moon", "Maia",
  "Kai", "Nofish", "Bella", "Jennifer", "Ryan", "Katerina", "Aiden", "Eldric Sage",
  "Mia", "Mochi", "Bellona", "Vincent", "Bunny", "Neil", "Elias", "Arthur",
  "Nini", "Seren", "Pip", "Stella", "Bodega", "Sonrisa", "Alek", "Dolce",
  "Sohee", "Ono Anna", "Lenn", "Emilien", "Andre", "Radio Gol", "Jada", "Dylan",
  "Li", "Marcus", "Roy", "Peter", "Sunny", "Eric", "Rocky", "Kiki",
];
const MINIMAX_TTS_VOICES = [
  "Chinese_wenrounvxing", "Wise_Woman", "Friendly_Person", "Inspirational_girl",
  "Deep_Voice_Man", "Calm_Woman", "Casual_Guy", "Lively_Girl",
  "Patient_Man", "Young_Knight", "Determined_Man", "Lovely_Girl",
  "Decent_Boy", "Imposing_Manner", "Elegant_Man", "Abbess",
  "Sweet_Girl_2", "Exuberant_Girl",
];

export const studioCatalog = {
  models: [
    {
      id: QWEN_MODEL,
      display_name: { "en-US": "Qwen3 TTS Flash", "zh-CN": "通义千问 Qwen3 TTS Flash" },
      brand_id: "alibaba",
      brand_name: "Alibaba",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["tts"],
      parameters: [
        {
          key: "voice",
          type: "enum",
          required: true,
          default: "Cherry",
          options: QWEN_TTS_VOICES,
          label: { "en-US": "Voice", "zh-CN": "音色" },
          description: { "en-US": "Qwen system voice.", "zh-CN": "通义千问系统音色。" },
        },
        {
          key: "languageType",
          type: "enum",
          default: "Auto",
          options: QWEN_TTS_LANGUAGES,
          label: { "en-US": "Language", "zh-CN": "语言" },
          description: { "en-US": "Language of the input text; Auto detects it.", "zh-CN": "输入文本语言；Auto 为自动检测。" },
        },
      ],
    },
    {
      id: MINIMAX_TTS_MODEL,
      display_name: { "en-US": "MiniMax Speech 2.8 HD", "zh-CN": "MiniMax 语音合成 2.8 HD" },
      brand_id: "minimax",
      brand_name: "MiniMax",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["tts"],
      parameters: [
        {
          key: "voice_id",
          type: "string",
          required: true,
          default: "Chinese_wenrounvxing",
          options: MINIMAX_TTS_VOICES,
          label: { "en-US": "Voice ID", "zh-CN": "音色 ID" },
          description: { "en-US": "MiniMax system or cloned voice ID.", "zh-CN": "MiniMax 系统音色或克隆音色 ID。" },
        },
        { key: "speed", type: "number", default: 1, min: 0.5, max: 2, step: 0.1, label: { "en-US": "Speed", "zh-CN": "语速" } },
        { key: "volume", type: "number", default: 1, min: 0.1, max: 10, step: 0.1, label: { "en-US": "Volume", "zh-CN": "音量" } },
        { key: "pitch", type: "number", default: 0, min: -12, max: 12, step: 1, label: { "en-US": "Pitch", "zh-CN": "音调" } },
        {
          key: "emotion",
          type: "enum",
          default: "",
          options: ["", ...Array.from(MINIMAX_TTS_EMOTIONS)],
          label: { "en-US": "Emotion", "zh-CN": "情绪" },
          description: { "en-US": "Empty lets the model pick emotion adaptively.", "zh-CN": "留空则由模型根据文本自适应情绪。" },
        },
        { key: "english_normalization", type: "boolean", default: false, label: { "en-US": "English Normalization", "zh-CN": "英文文本规范化" } },
        { key: "pronunciation_dict", type: "string", label: { "en-US": "Pronunciation Dictionary", "zh-CN": "发音词典" } },
      ],
    },
    {
      id: MINIMAX_VOICE_CLONE_MODEL,
      display_name: { "en-US": "MiniMax Voice Clone", "zh-CN": "MiniMax 音色克隆" },
      brand_id: "minimax",
      brand_name: "MiniMax",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["voice_clone"],
      canvas_slots: {
        input_slots: [{ key: "audio", type: "audio", required: true, min_count: 1, max_count: 1, accept: ["audio/*"] }],
      },
      parameters: [
        { key: "voice_id", type: "string", required: true, label: { "en-US": "Custom Voice ID", "zh-CN": "自定义音色 ID" } },
        { key: "clone_model", type: "enum", default: "speech-02-hd", options: MINIMAX_VOICE_CLONE_MODELS, label: { "en-US": "Target Model", "zh-CN": "目标模型" } },
        { key: "reference_text", type: "string", label: { "en-US": "Reference Text", "zh-CN": "参考文本" } },
        { key: "accuracy", type: "number", default: 0.7, min: 0, max: 1, step: 0.05, label: { "en-US": "Accuracy", "zh-CN": "相似度" } },
        { key: "noise_reduction", type: "boolean", default: false, label: { "en-US": "Noise Reduction", "zh-CN": "降噪" } },
        { key: "volume_normalization", type: "boolean", default: false, label: { "en-US": "Volume Normalization", "zh-CN": "音量归一化" } },
      ],
    },
    {
      id: DOUBAO_TTS_MODEL,
      display_name: { "en-US": "Doubao Seed TTS 2.0", "zh-CN": "豆包 Seed TTS 2.0" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["tts"],
      parameters: [
        {
          key: "speaker",
          type: "string",
          required: true,
          default: "zh_male_shaonianzixin_uranus_bigtts",
          options: ["zh_male_shaonianzixin_uranus_bigtts"],
          label: { "en-US": "Speaker", "zh-CN": "音色" },
        },
        { key: "format", type: "enum", default: "mp3", options: ["mp3", "wav", "ogg_opus", "pcm"], label: { "en-US": "Format", "zh-CN": "音频格式" } },
        { key: "sample_rate", type: "enum", default: "24000", options: ["8000", "16000", "22050", "24000", "32000", "44100", "48000"], label: { "en-US": "Sample Rate", "zh-CN": "采样率" } },
        { key: "speech_rate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Speech Rate", "zh-CN": "语速" } },
        { key: "loudness_rate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Loudness Rate", "zh-CN": "音量" } },
        { key: "bit_rate", type: "number", default: 64000, min: 64000, max: 160000, step: 1000, label: { "en-US": "Bit Rate", "zh-CN": "比特率" } },
        { key: "pitch", type: "number", default: 0, min: -12, max: 12, step: 1, label: { "en-US": "Pitch", "zh-CN": "音调" } },
        { key: "enable_subtitle", type: "boolean", default: false, label: { "en-US": "Enable Subtitle", "zh-CN": "返回字幕时间戳" } },
        { key: "explicit_language", type: "enum", default: "", options: DOUBAO_TTS_EXPLICIT_LANGUAGES, label: { "en-US": "Explicit Language", "zh-CN": "指定语言" } },
        { key: "explicit_dialect", type: "string", label: { "en-US": "Explicit Dialect", "zh-CN": "指定方言" } },
        { key: "max_length_to_filter_parenthesis", type: "enum", default: 100, options: [0, 100], label: { "en-US": "Parenthesis Filter", "zh-CN": "括号过滤" } },
        { key: "silence_duration", type: "number", min: 0, max: 30000, step: 1, label: { "en-US": "Silence Duration (ms)", "zh-CN": "尾静音时长（毫秒）" } },
        { key: "disable_markdown_filter", type: "boolean", default: false, label: { "en-US": "Disable Markdown Filter", "zh-CN": "禁用 Markdown 过滤" } },
        { key: "disable_emoji_filter", type: "boolean", default: false, label: { "en-US": "Disable Emoji Filter", "zh-CN": "禁用 Emoji 过滤" } },
        { key: "enable_latex_tn", type: "boolean", default: false, label: { "en-US": "Enable LaTeX TN", "zh-CN": "启用 LaTeX 规范化" } },
      ],
    },
    {
      id: DOUBAO_SEED_AUDIO_MODEL,
      display_name: { "en-US": "Doubao Seed Audio 1.0", "zh-CN": "豆包 Seed Audio 1.0" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["tts", "audio_generation"],
      canvas_slots: {
        input_slots: [
          { key: "images", type: "image", required: false, min_count: 0, max_count: 1, accept: ["image/*"] },
          { key: "videos", type: "video", required: false, min_count: 0, max_count: 1, accept: ["video/*"] },
          { key: "audios", type: "audio", required: false, min_count: 0, max_count: 1, accept: ["audio/*"] },
        ],
      },
      parameters: [
        {
          key: "speaker",
          type: "string",
          required: false,
          label: { "en-US": "Speaker", "zh-CN": "音色" },
          description: { "en-US": "System voice, used when no reference audio, video or image is connected.", "zh-CN": "未连接参考音频、视频或图片时使用的系统音色。" },
        },
        { key: "format", type: "enum", default: "wav", options: ["wav", "mp3", "pcm", "ogg_opus"], label: { "en-US": "Format", "zh-CN": "音频格式" } },
        { key: "sample_rate", type: "enum", default: "24000", options: ["8000", "16000", "24000", "32000", "44100"], label: { "en-US": "Sample Rate", "zh-CN": "采样率" } },
        { key: "speech_rate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Speech Rate", "zh-CN": "语速" } },
        { key: "loudness_rate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Loudness Rate", "zh-CN": "音量" } },
        { key: "pitch_rate", type: "number", default: 0, min: -12, max: 12, step: 1, label: { "en-US": "Pitch Rate", "zh-CN": "音调" } },
        { key: "reference_start", type: "number", min: 0, step: 0.1, label: { "en-US": "Reference Start (s)", "zh-CN": "参考起始时间（秒）" } },
        { key: "reference_end", type: "number", min: 0, step: 0.1, label: { "en-US": "Reference End (s)", "zh-CN": "参考结束时间（秒）" } },
      ],
    },
    {
      id: DOUBAO_SEED_AUDIO_15_GENERATION_MODEL,
      display_name: { "en-US": "Doubao Seed Audio 1.5 Generation", "zh-CN": "豆包 Seed Audio 1.5 音频生成" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      is_new: true,
      capabilities: ["audio_generation"],
      canvas_slots: {
        input_slots: [
          {
            key: "audios",
            field_key: "audioUrls",
            type: "audio",
            required: false,
            min_count: 0,
            max_count: 6,
            max_size_mb: 15,
            max_size_bytes: 15 * 1024 * 1024,
            formats: ["MP3", "WAV"],
            accept: ["audio/mpeg", "audio/wav", "audio/*"],
          },
          {
            key: "images",
            field_key: "imageUrl",
            type: "image",
            required: false,
            min_count: 0,
            max_count: 1,
            max_size_mb: 10,
            max_size_bytes: 10 * 1024 * 1024,
            formats: ["JPG", "JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF", "HEIC", "HEIF"],
            accept: ["image/*"],
          },
        ],
      },
      parameters: [
        { key: "outputFormat", type: "enum", default: "wav", options: DOUBAO_SEED_AUDIO_15_OUTPUT_FORMATS, label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
        { key: "sampleRate", type: "enum", default: "44100", options: DOUBAO_SEED_AUDIO_15_SAMPLE_RATES, label: { "en-US": "Sample Rate", "zh-CN": "采样率" } },
        { key: "speechRate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Speech Rate", "zh-CN": "语速" } },
        { key: "loudnessRate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Loudness Rate", "zh-CN": "音量" } },
        { key: "pitchRate", type: "number", default: 0, min: -12, max: 12, step: 1, label: { "en-US": "Pitch Rate", "zh-CN": "音调" } },
      ],
    },
    {
      id: DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL,
      display_name: { "en-US": "Doubao Seed Audio 1.5 Video Voice-Over", "zh-CN": "豆包 Seed Audio 1.5 视频配音" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      is_new: true,
      capabilities: ["video_voice_over", "audio_generation"],
      canvas_slots: {
        input_slots: [
          {
            key: "videos",
            field_key: "videoUrl",
            type: "video",
            required: true,
            min_count: 1,
            max_count: 1,
            max_size_mb: 200,
            max_size_bytes: 200 * 1024 * 1024,
            formats: ["MP4", "MOV"],
            accept: ["video/mp4", "video/quicktime", "video/*"],
          },
          {
            key: "audios",
            field_key: "audioUrls",
            type: "audio",
            required: false,
            min_count: 0,
            max_count: 6,
            max_size_mb: 15,
            max_size_bytes: 15 * 1024 * 1024,
            formats: ["MP3", "WAV"],
            accept: ["audio/mpeg", "audio/wav", "audio/*"],
          },
        ],
      },
      parameters: [
        { key: "outputFormat", type: "enum", default: "wav", options: DOUBAO_SEED_AUDIO_15_OUTPUT_FORMATS, label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
        { key: "sampleRate", type: "enum", default: "44100", options: DOUBAO_SEED_AUDIO_15_SAMPLE_RATES, label: { "en-US": "Sample Rate", "zh-CN": "采样率" } },
        { key: "speechRate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Speech Rate", "zh-CN": "语速" } },
        { key: "loudnessRate", type: "number", default: 0, min: -50, max: 100, step: 1, label: { "en-US": "Loudness Rate", "zh-CN": "音量" } },
        { key: "pitchRate", type: "number", default: 0, min: -12, max: 12, step: 1, label: { "en-US": "Pitch Rate", "zh-CN": "音调" } },
      ],
    },
    {
      id: DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL,
      display_name: { "en-US": "Doubao Seed Audio 1.5 Stem Separation", "zh-CN": "豆包 Seed Audio 1.5 音频分轨" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "tool",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      is_new: true,
      capabilities: ["stem_separation"],
      canvas_slots: {
        input_slots: [
          {
            key: "audios",
            field_key: "audioUrls",
            type: "audio",
            required: true,
            min_count: 1,
            max_count: 1,
            max_size_mb: 90,
            max_size_bytes: 90 * 1024 * 1024,
            formats: ["MP3", "WAV"],
            accept: ["audio/mpeg", "audio/wav", "audio/*"],
          },
        ],
      },
      parameters: [
        {
          key: "prompt",
          type: "string",
          required: true,
          label: { "en-US": "Separation Prompt", "zh-CN": "分离指令" },
          description: {
            "en-US": "Describe the sound or track to separate or extract (e.g. extract vocals, separate background music; up to 5000 characters).",
            "zh-CN": "描述要提取或分离的声音或音轨（如提取人声、分离背景音乐，最多 5000 字符）。",
          },
        },
        { key: "outputFormat", type: "enum", default: "wav", options: DOUBAO_SEED_AUDIO_15_SEPARATION_FORMATS, label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
        { key: "sampleRate", type: "enum", default: "44100", options: DOUBAO_SEED_AUDIO_15_SAMPLE_RATES, label: { "en-US": "Sample Rate", "zh-CN": "采样率" } },
      ],
    },
    {
      id: DOUBAO_SEED_AUDIO_15_DUBBING_MODEL,
      display_name: { "en-US": "Doubao Seed Audio 1.5 Video Dubbing", "zh-CN": "豆包 Seed Audio 1.5 视频翻配" },
      brand_id: "bytedance",
      brand_name: "ByteDance",
      kind: "tool",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      is_new: true,
      capabilities: ["dubbing"],
      canvas_slots: {
        input_slots: [
          {
            key: "videos",
            field_key: "videoUrl",
            type: "video",
            required: true,
            min_count: 1,
            max_count: 1,
            max_size_mb: 200,
            max_size_bytes: 200 * 1024 * 1024,
            formats: ["MP4", "MOV"],
            accept: ["video/mp4", "video/quicktime", "video/*"],
          },
        ],
      },
      parameters: [
        { key: "targetLanguage", type: "enum", required: true, default: "en", options: DOUBAO_SEED_AUDIO_15_DUBBING_LANGUAGES, label: { "en-US": "Target Language", "zh-CN": "目标语言" } },
        { key: "dialogueEnhancement", type: "enum", default: "off", options: DOUBAO_SEED_AUDIO_15_DIALOGUE_ENHANCEMENTS, label: { "en-US": "Dialogue Enhancement", "zh-CN": "人声增强" } },
        { key: "customSubtitleUrl", type: "string", label: { "en-US": "Custom Subtitle URL (SRT)", "zh-CN": "自定义字幕地址（SRT）" } },
      ],
      rules: [{ when: { capability: "dubbing" }, override_prompt_required: false }],
    },
    {
      id: MUREKA_MODEL,
      display_name: { "en-US": "Mureka v9", "zh-CN": "Mureka v9 音乐生成" },
      brand_id: "mureka",
      brand_name: "Mureka",
      kind: "audio",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: ["song", "instrumental", "lyrics", "custom_music", "instrumental_music"],
      canvas_slots: { count: { min: 1, max: 3, default: 1 } },
      parameters: [
        { key: "mode", type: "enum", required: true, default: "song", options: ["song", "instrumental", "lyrics"], label: { "en-US": "Mode", "zh-CN": "模式" } },
        { key: "n", type: "enum", default: 1, min: 1, max: 3, step: 1, options: [1, 2, 3], label: { "en-US": "Tracks", "zh-CN": "生成首数" } },
        { key: "style", type: "string", label: { "en-US": "Style", "zh-CN": "音乐风格" }, description: { "en-US": "Optional music style, mood and instrumentation, up to 1024 characters.", "zh-CN": "可选音乐风格、情绪与配器描述，最多 1024 字符。" } },
        { key: "lyrics", type: "string", label: { "en-US": "Lyrics", "zh-CN": "歌词" }, description: { "en-US": "Custom lyrics for song generation.", "zh-CN": "歌曲生成的自定义歌词。" } },
      ],
    },
  ],
};

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function object(value, message) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  return value;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function requiredText(value, field, maximum) {
  const text = trimmed(value);
  if (!text || text.length > maximum) throw new Error(field + " must be a non-empty string of at most " + maximum + " characters");
  return text;
}

function optionalText(value, field, maximum) {
  if (typeof value !== "string") throw new Error(field + " must be a string");
  if (!value.trim() || value.length > maximum) throw new Error(field + " must be a non-empty string of at most " + maximum + " characters");
  return value.trim();
}

function integer(value, field, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(field + " must be an integer between " + minimum + " and " + maximum);
  }
  return value;
}

function number(value, field, minimum, maximum) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(field + " must be a number between " + minimum + " and " + maximum);
  }
  return value;
}

function boolean(value, field) {
  if (typeof value !== "boolean") throw new Error(field + " must be a boolean");
  return value;
}

function oneOf(value, field, values) {
  if (!values.includes(value)) throw new Error(field + " must be one of " + values.join(", "));
  return value;
}

function profileFor(model) {
  const profile = PROFILES[trimmed(model)];
  if (!profile) throw new Error("unsupported RunningHub audio model");
  return profile;
}

function checkFields(request, model, fields) {
  for (const field of Object.keys(request)) {
    if (!fields.includes(field)) throw new Error("unsupported field for " + model + ": " + field);
  }
}

function qwenBilledCharacters(text) {
  let count = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    count +=
      (codePoint >= 0x3400 && codePoint <= 0x4dbf) ||
      (codePoint >= 0x4e00 && codePoint <= 0x9fff) ||
      (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
      (codePoint >= 0x20000 && codePoint <= 0x2ebef) ||
      (codePoint >= 0x30000 && codePoint <= 0x323af)
        ? 2
        : 1;
  }
  return count;
}

function qwenRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, QWEN_MODEL, ["model", "text", "voice", "languageType"]);
  const text = requiredText(request.text, "text", 1200);
  if (qwenBilledCharacters(text) > 600) throw new Error("text must be at most 600 billed characters");
  const voice = request.voice === undefined ? "Cherry" : requiredText(request.voice, "voice", 128);
  const languageType = request.languageType === undefined ? "Auto" : oneOf(request.languageType, "languageType", QWEN_TTS_LANGUAGES);
  return { text: text, voice: voice, languageType: languageType };
}

function minimaxTTSRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, MINIMAX_TTS_MODEL, [
    "model",
    "text",
    "pronunciation_dict",
    "voice_id",
    "speed",
    "volume",
    "pitch",
    "emotion",
    "enable_base64_output",
    "english_normalization",
  ]);
  // System, cloned and designed voices share this field. The client catalog
  // chooses which IDs to offer; RunningHub fails unknown IDs without a charge.
  const voiceID = requiredText(request.voice_id, "voice_id", 128);
  if (/[\u0000-\u001f\u007f-\u009f]/.test(voiceID)) throw new Error("voice_id must not contain control characters");
  const output = {
    text: requiredText(request.text, "text", 10000),
    voice_id: voiceID,
    enable_base64_output: request.enable_base64_output === undefined ? false : boolean(request.enable_base64_output, "enable_base64_output"),
    english_normalization: request.english_normalization === undefined ? false : boolean(request.english_normalization, "english_normalization"),
  };
  if (request.pronunciation_dict !== undefined) output.pronunciation_dict = optionalText(request.pronunciation_dict, "pronunciation_dict", 10000);
  if (request.speed !== undefined) output.speed = number(request.speed, "speed", 0.5, 2);
  if (request.volume !== undefined) output.volume = number(request.volume, "volume", 0.1, 10);
  if (request.pitch !== undefined) output.pitch = integer(request.pitch, "pitch", -12, 12);
  if (request.emotion !== undefined) {
    const emotion = optionalText(request.emotion, "emotion", 32);
    if (!MINIMAX_TTS_EMOTIONS.has(emotion)) throw new Error("unsupported emotion");
    output.emotion = emotion;
  }
  return output;
}

// Keep canonical gateway field names so repeated normalization across
// decodeStudioSubmit, extractUsage, buildSubmitRequest and parseSubmitResponse
// stays idempotent; buildSubmitRequest translates to RunningHub's wire fields.
function minimaxVoiceCloneRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, MINIMAX_VOICE_CLONE_MODEL, [
    "model",
    "audio_url",
    "voice_id",
    "reference_text",
    "accuracy",
    "noise_reduction",
    "volume_normalization",
    "clone_model",
  ]);
  const voiceID = requiredText(request.voice_id, "voice_id", 64);
  if (!/^[A-Za-z][A-Za-z0-9_-]{7,63}$/.test(voiceID)) {
    throw new Error("voice_id must match [A-Za-z][A-Za-z0-9_-]* and contain 8 to 64 characters");
  }
  const output = {
    audio_url: httpsURL(request.audio_url, "audio_url"),
    voice_id: voiceID,
    accuracy: request.accuracy === undefined ? 0.7 : number(request.accuracy, "accuracy", 0, 1),
    noise_reduction: request.noise_reduction === undefined ? false : boolean(request.noise_reduction, "noise_reduction"),
    volume_normalization: request.volume_normalization === undefined ? false : boolean(request.volume_normalization, "volume_normalization"),
    clone_model: request.clone_model === undefined ? "speech-02-hd" : oneOf(request.clone_model, "clone_model", MINIMAX_VOICE_CLONE_MODELS),
  };
  if (hasOwn(request, "reference_text") && request.reference_text !== undefined) {
    if (typeof request.reference_text !== "string") throw new Error("reference_text must be a string");
    if (request.reference_text.trim()) output.reference_text = optionalText(request.reference_text, "reference_text", 10000);
  }
  return output;
}

function doubaoTTSRequest(value) {
  const request = object(value, "request body must be an object");
  // model selects the gateway profile only; it is never forwarded upstream.
  checkFields(request, DOUBAO_TTS_MODEL, [
    "model",
    "text",
    "speaker",
    "format",
    "sample_rate",
    "speech_rate",
    "loudness_rate",
    "bit_rate",
    "pitch",
    "enable_subtitle",
    "explicit_language",
    "explicit_dialect",
    "max_length_to_filter_parenthesis",
    "silence_duration",
    "disable_markdown_filter",
    "disable_emoji_filter",
    "enable_latex_tn",
  ]);
  const output = {
    text: requiredText(request.text, "text", 10000),
    speaker: requiredText(request.speaker, "speaker", 256),
  };
  if (hasOwn(request, "format")) {
    output.format = oneOf(optionalText(request.format, "format", 64), "format", ["mp3", "wav", "ogg_opus", "pcm"]);
  }
  if (hasOwn(request, "sample_rate")) {
    output.sample_rate = oneOf(
      request.sample_rate,
      "sample_rate",
      ["8000", "16000", "22050", "24000", "32000", "44100", "48000"],
    );
  }
  if (hasOwn(request, "speech_rate")) output.speech_rate = integer(request.speech_rate, "speech_rate", -50, 100);
  if (hasOwn(request, "loudness_rate")) {
    output.loudness_rate = integer(request.loudness_rate, "loudness_rate", -50, 100);
  }
  if (hasOwn(request, "bit_rate")) {
    if (hasOwn(output, "format") && output.format !== "mp3") throw new Error("bit_rate is supported only when format is mp3");
    output.bit_rate = integer(request.bit_rate, "bit_rate", 64000, 160000);
  }
  if (hasOwn(request, "pitch")) output.pitch = integer(request.pitch, "pitch", -12, 12);
  if (hasOwn(request, "enable_subtitle")) output.enable_subtitle = boolean(request.enable_subtitle, "enable_subtitle");
  if (hasOwn(request, "explicit_language")) {
    const language = oneOf(request.explicit_language, "explicit_language", DOUBAO_TTS_EXPLICIT_LANGUAGES);
    if (language) output.explicit_language = language;
  }
  if (hasOwn(request, "explicit_dialect")) {
    output.explicit_dialect = optionalText(request.explicit_dialect, "explicit_dialect", 64);
  }
  if (hasOwn(request, "max_length_to_filter_parenthesis")) {
    output.max_length_to_filter_parenthesis = oneOf(
      request.max_length_to_filter_parenthesis,
      "max_length_to_filter_parenthesis",
      [0, 100],
    );
  }
  if (hasOwn(request, "silence_duration")) {
    output.silence_duration = integer(request.silence_duration, "silence_duration", 0, 30000);
  }
  if (hasOwn(request, "disable_markdown_filter")) {
    output.disable_markdown_filter = boolean(request.disable_markdown_filter, "disable_markdown_filter");
  }
  if (hasOwn(request, "disable_emoji_filter")) {
    output.disable_emoji_filter = boolean(request.disable_emoji_filter, "disable_emoji_filter");
  }
  if (hasOwn(request, "enable_latex_tn")) output.enable_latex_tn = boolean(request.enable_latex_tn, "enable_latex_tn");
  return output;
}

function httpsURL(value, field) {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\/[^/\s@?#]+(?:[/?#][^\s]*)?$/i.test(value)) {
    throw new Error(field + " must be an absolute https URL without userinfo");
  }
  return value;
}

function seedAudioReference(request, output) {
  const references = [];
  for (const field of ["speaker", "audio_url", "image_url"]) {
    if (!hasOwn(request, field)) continue;
    if (typeof request[field] !== "string") throw new Error(field + " must be a string");
    if (!trimmed(request[field])) continue;
    references.push(field);
  }
  if (references.length !== 1) throw new Error("exactly one of speaker, audio_url, image_url is required");
  const field = references[0];
  if (field === "speaker") output.speaker = optionalText(request.speaker, "speaker", 256);
  else output[field] = httpsURL(request[field], field);
}

function doubaoSeedAudioRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, DOUBAO_SEED_AUDIO_MODEL, [
    "model",
    "text_prompt",
    "speaker",
    "audio_url",
    "image_url",
    "format",
    "sample_rate",
    "speech_rate",
    "loudness_rate",
    "pitch_rate",
  ]);
  const output = { text_prompt: requiredText(request.text_prompt, "text_prompt", 3000) };
  seedAudioReference(request, output);
  output.speech_rate = integer(request.speech_rate, "speech_rate", -50, 100);
  if (hasOwn(request, "format")) {
    output.format = oneOf(optionalText(request.format, "format", 64), "format", ["wav", "mp3", "pcm", "ogg_opus"]);
  }
  if (hasOwn(request, "sample_rate")) {
    output.sample_rate = oneOf(request.sample_rate, "sample_rate", ["8000", "16000", "24000", "32000", "44100"]);
  }
  if (hasOwn(request, "loudness_rate")) {
    output.loudness_rate = integer(request.loudness_rate, "loudness_rate", -50, 100);
  }
  if (hasOwn(request, "pitch_rate")) output.pitch_rate = integer(request.pitch_rate, "pitch_rate", -12, 12);
  return output;
}

function httpsURLArray(value, field, minimum, maximum) {
  if (!Array.isArray(value)) throw new Error(field + " must be an array of https URLs");
  if (value.length < minimum || value.length > maximum) {
    if (minimum === maximum) throw new Error(field + " must contain exactly " + minimum + " URL");
    throw new Error(field + " must contain between " + minimum + " and " + maximum + " URLs");
  }
  return value.map(function (entry) {
    return httpsURL(entry, field);
  });
}

function durationSeconds(value, required) {
  if (value === undefined) {
    if (required) {
      throw new Error("duration_seconds must be a finite number greater than 0 and at most " + DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS);
    }
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS) {
    throw new Error("duration_seconds must be a finite number greater than 0 and at most " + DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS);
  }
  return value;
}

function applySeedAudio15AudioParams(request, output, formats) {
  if (hasOwn(request, "outputFormat")) {
    output.outputFormat = oneOf(optionalText(request.outputFormat, "outputFormat", 32), "outputFormat", formats);
  }
  if (hasOwn(request, "sampleRate")) {
    output.sampleRate = oneOf(request.sampleRate, "sampleRate", DOUBAO_SEED_AUDIO_15_SAMPLE_RATES);
  }
  if (hasOwn(request, "speechRate")) output.speechRate = integer(request.speechRate, "speechRate", -50, 100);
  if (hasOwn(request, "loudnessRate")) output.loudnessRate = integer(request.loudnessRate, "loudnessRate", -50, 100);
  if (hasOwn(request, "pitchRate")) output.pitchRate = integer(request.pitchRate, "pitchRate", -12, 12);
}

function doubaoSeedAudio15GenerationRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, DOUBAO_SEED_AUDIO_15_GENERATION_MODEL, [
    "model",
    "prompt",
    "audioUrls",
    "imageUrl",
    "outputFormat",
    "sampleRate",
    "speechRate",
    "loudnessRate",
    "pitchRate",
    "duration_seconds",
  ]);
  const output = { prompt: requiredText(request.prompt, "prompt", 5000) };
  let hasAudio = false;
  if (hasOwn(request, "audioUrls")) {
    const urls = httpsURLArray(request.audioUrls, "audioUrls", 0, 6);
    if (urls.length > 0) {
      output.audioUrls = urls;
      hasAudio = true;
    }
  }
  let hasImage = false;
  if (hasOwn(request, "imageUrl")) {
    if (typeof request.imageUrl !== "string") throw new Error("imageUrl must be a string");
    if (trimmed(request.imageUrl)) {
      output.imageUrl = httpsURL(request.imageUrl, "imageUrl");
      hasImage = true;
    }
  }
  if (hasAudio && hasImage) throw new Error("audioUrls and imageUrl cannot be used together");
  applySeedAudio15AudioParams(request, output, DOUBAO_SEED_AUDIO_15_OUTPUT_FORMATS);
  const duration = durationSeconds(request.duration_seconds, false);
  if (duration !== undefined) output.duration_seconds = duration;
  return output;
}

function doubaoSeedAudio15VoiceOverRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL, [
    "model",
    "prompt",
    "videoUrl",
    "audioUrls",
    "outputFormat",
    "sampleRate",
    "speechRate",
    "loudnessRate",
    "pitchRate",
    "duration_seconds",
  ]);
  const output = {
    prompt: requiredText(request.prompt, "prompt", 5000),
    videoUrl: httpsURL(request.videoUrl, "videoUrl"),
    duration_seconds: durationSeconds(request.duration_seconds, true),
  };
  if (hasOwn(request, "audioUrls")) {
    const urls = httpsURLArray(request.audioUrls, "audioUrls", 0, 6);
    if (urls.length > 0) output.audioUrls = urls;
  }
  applySeedAudio15AudioParams(request, output, DOUBAO_SEED_AUDIO_15_OUTPUT_FORMATS);
  return output;
}

function doubaoSeedAudio15SeparationRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL, [
    "model",
    "prompt",
    "audioUrls",
    "outputFormat",
    "sampleRate",
    "duration_seconds",
  ]);
  const output = {
    prompt: requiredText(request.prompt, "prompt", 5000),
    audioUrls: httpsURLArray(request.audioUrls, "audioUrls", 1, 1),
    duration_seconds: durationSeconds(request.duration_seconds, true),
  };
  if (hasOwn(request, "outputFormat")) {
    output.outputFormat = oneOf(optionalText(request.outputFormat, "outputFormat", 32), "outputFormat", DOUBAO_SEED_AUDIO_15_SEPARATION_FORMATS);
  }
  if (hasOwn(request, "sampleRate")) {
    output.sampleRate = oneOf(request.sampleRate, "sampleRate", DOUBAO_SEED_AUDIO_15_SAMPLE_RATES);
  }
  return output;
}

function doubaoSeedAudio15DubbingRequest(value) {
  const request = object(value, "request body must be an object");
  checkFields(request, DOUBAO_SEED_AUDIO_15_DUBBING_MODEL, [
    "model",
    "videoUrl",
    "targetLanguage",
    "dialogueEnhancement",
    "customSubtitleUrl",
    "duration_seconds",
  ]);
  const output = {
    videoUrl: httpsURL(request.videoUrl, "videoUrl"),
    targetLanguage: oneOf(request.targetLanguage, "targetLanguage", DOUBAO_SEED_AUDIO_15_DUBBING_LANGUAGES),
    duration_seconds: durationSeconds(request.duration_seconds, true),
  };
  if (hasOwn(request, "dialogueEnhancement")) {
    output.dialogueEnhancement = oneOf(
      optionalText(request.dialogueEnhancement, "dialogueEnhancement", 32),
      "dialogueEnhancement",
      DOUBAO_SEED_AUDIO_15_DIALOGUE_ENHANCEMENTS,
    );
  }
  if (hasOwn(request, "customSubtitleUrl")) {
    if (typeof request.customSubtitleUrl !== "string") throw new Error("customSubtitleUrl must be a string");
    if (trimmed(request.customSubtitleUrl)) {
      if (request.customSubtitleUrl.length > 2000) throw new Error("customSubtitleUrl must be at most 2000 characters");
      output.customSubtitleUrl = httpsURL(request.customSubtitleUrl, "customSubtitleUrl");
    }
  }
  return output;
}

function murekaCount(request) {
  if (!hasOwn(request, "n")) return 1;
  const count = typeof request.n === "string" && /^\d{1,2}$/.test(request.n.trim()) ? Number(request.n.trim()) : request.n;
  return integer(count, "n", 1, 3);
}

// The normalized body keeps mode so repeated normalization and endpoint
// selection agree; buildSubmitRequest removes it before sending. Phase one is
// text-only: reference, vocal, melody and instrumental IDs and stream are
// rejected by checkFields.
function murekaRequest(value) {
  const request = object(value, "request body must be an object");
  const mode = oneOf(request.mode, "mode", Object.keys(MUREKA_ENDPOINTS));
  const label = MUREKA_MODEL + " " + mode + " mode";
  if (mode === "lyrics") {
    checkFields(request, label, ["model", "mode", "prompt"]);
    return { mode: mode, prompt: requiredText(request.prompt, "prompt", 1024) };
  }
  if (mode === "instrumental") {
    checkFields(request, label, ["model", "mode", "prompt", "n"]);
    return { mode: mode, prompt: requiredText(request.prompt, "prompt", 1024), n: murekaCount(request) };
  }
  checkFields(request, label, ["model", "mode", "lyrics", "prompt", "n"]);
  const output = { mode: mode, lyrics: requiredText(request.lyrics, "lyrics", 3000) };
  if (hasOwn(request, "prompt")) {
    if (typeof request.prompt !== "string") throw new Error("prompt must be a string");
    if (request.prompt.trim()) output.prompt = optionalText(request.prompt, "prompt", 1024);
  }
  output.n = murekaCount(request);
  return output;
}

function requestForModel(model, value) {
  if (model === QWEN_MODEL) return qwenRequest(value);
  if (model === MINIMAX_TTS_MODEL) return minimaxTTSRequest(value);
  if (model === MINIMAX_VOICE_CLONE_MODEL) return minimaxVoiceCloneRequest(value);
  if (model === DOUBAO_TTS_MODEL) return doubaoTTSRequest(value);
  if (model === DOUBAO_SEED_AUDIO_MODEL) return doubaoSeedAudioRequest(value);
  if (model === DOUBAO_SEED_AUDIO_15_GENERATION_MODEL) return doubaoSeedAudio15GenerationRequest(value);
  if (model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL) return doubaoSeedAudio15VoiceOverRequest(value);
  if (model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL) return doubaoSeedAudio15SeparationRequest(value);
  if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) return doubaoSeedAudio15DubbingRequest(value);
  if (model === MUREKA_MODEL) return murekaRequest(value);
  throw new Error("unsupported RunningHub audio model");
}

function selectedModel(ctx) {
  const model = trimmed(ctx.upstreamModel || ctx.model);
  profileFor(model);
  return model;
}

function requestURL(baseUrl, endpoint) {
  const root = trimmed(baseUrl).replace(/\/+$/, "");
  if (!root) throw new Error("RunningHub base URL is required");
  return root + "/openapi/v2/" + endpoint;
}

function authorization(ctx) {
  const credential = trimmed(ctx.apiKey);
  if (!credential) throw new Error("RunningHub channel credential is required");
  return "Bearer " + credential;
}

function taskData(value, message) {
  const body = object(value, message);
  if (!trimmed(body.taskId)) throw new Error("RunningHub response is missing taskId");
  if (!trimmed(body.status)) throw new Error("RunningHub response is missing status");
  return body;
}

function failureReason(body) {
  return trimmed(body.errorMessage) || trimmed(body.errorCode) || "RunningHub audio task failed";
}

function upstreamCNY(body) {
  const usage = body && body.usage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return null;
  let total = 0;
  let found = false;
  for (const field of ["consumeMoney", "thirdPartyConsumeMoney"]) {
    const value = usage[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) return null;
    found = true;
    total += Number(value);
  }
  const coins = usage.consumeCoins;
  if (coins !== undefined && coins !== null) {
    if (typeof coins !== "string" || !/^\d+(?:\.\d+)?$/.test(coins)) return null;
    found = true;
    total += Number(coins) / 250;
  }
  if (!found || !Number.isFinite(total) || total < 0 || total > MAX_UPSTREAM_CREDITS) return null;
  return total;
}

function audioEntries(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.results)) return [];
  const entries = [];
  const urls = new Set();
  for (const result of data.results) {
    if (!result || typeof result !== "object" || Array.isArray(result)) continue;
    const url = trimmed(result.url);
    if (!/^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(url) || urls.has(url)) continue;
    urls.add(url);
    entries.push({ url: url, outputType: trimmed(result.outputType).toLowerCase() });
    if (entries.length === 16) break;
  }
  return entries;
}

// Mureka lyrics arrive as text results; title results, when present, pair
// with lyrics in order. Song ID results are not lyrics.
function lyricEntries(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.results)) return [];
  const lyrics = [];
  const titles = [];
  for (const result of data.results) {
    if (!result || typeof result !== "object" || Array.isArray(result)) continue;
    if (trimmed(result.outputType).toLowerCase() !== "text" || !trimmed(result.text)) continue;
    const name = trimmed(result.name).toLowerCase();
    if (name === "songids") continue;
    if (name === "title" || name === "titles") {
      titles.push(trimmed(result.text));
      continue;
    }
    let entry = { text: result.text };
    if (/^\s*\{/.test(result.text)) {
      try {
        const parsed = JSON.parse(result.text);
        if (parsed && typeof parsed.lyrics === "string" && parsed.lyrics.trim()) {
          entry = { text: parsed.lyrics };
          if (trimmed(parsed.title)) entry.title = trimmed(parsed.title);
        }
      } catch (_error) {
        // Plain text that happens to start with a brace stays as it is.
      }
    }
    lyrics.push(entry);
    if (lyrics.length === 16) break;
  }
  return lyrics.map(function (entry, index) {
    const output = { outputType: "text", text: entry.text };
    const title = entry.title || titles[index];
    if (title) output.title = title;
    return output;
  });
}

function mimeType(outputType) {
  return (
    {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      pcm: "audio/pcm",
      m4a: "audio/mp4",
      ogg: "audio/ogg",
      ogg_opus: "audio/ogg",
      flac: "audio/flac",
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/mp4",
      webm: "video/webm",
      srt: "application/x-subrip",
      vtt: "text/vtt",
      zip: "application/zip",
    }[outputType] || ""
  );
}

function artifactDescriptor(outputType, index) {
  const type = trimmed(outputType).toLowerCase();
  if (type === "mp4" || type === "mov" || type === "m4v" || type === "webm") {
    return { key: "video-" + index, type: "video", mimeType: mimeType(type) || "video/mp4" };
  }
  if (type === "srt" || type === "vtt" || type === "zip") {
    return { key: "file-" + index, type: "file", mimeType: mimeType(type) || "application/octet-stream" };
  }
  return { key: "audio-" + index, type: "audio", mimeType: mimeType(type) };
}

function nativeTask(task) {
  const status = String(task.status || "").toUpperCase();
  let data = task.data === undefined ? null : task.data;
  if (data && typeof data === "object" && !Array.isArray(data) && (data.model === MINIMAX_VOICE_CLONE_MODEL || trimmed(data.custom_voice_id))) {
    const clone = { expires_after_unused_days: 7 };
    const voiceID = trimmed(data.voice_id) || trimmed(data.custom_voice_id);
    if (voiceID) clone.voice_id = voiceID;
    const previewURL = trimmed(data.audio_url);
    if (previewURL) clone.audio_url = previewURL;
    data = clone;
  }
  // Mureka also lists song IDs as text results; clients receive one entry
  // per audio file, or one per lyrics candidate for lyrics tasks.
  if (data && typeof data === "object" && !Array.isArray(data) && Array.isArray(data.results)) {
    const audio = audioEntries(data);
    data = { ...data, results: audio.length > 0 ? audio : lyricEntries(data) };
  }
  const output = {
    task_id: task.task_id || "",
    status: status,
    progress: task.progress || "",
    fail_reason: task.fail_reason || "",
    data: data,
  };
  if (status === "SUCCESS") {
    output.artifact_metadata = {
      source: "RunningHub temporary result URL",
      expires_in_hours: 24,
    };
  }
  return output;
}

export function buildSubmitRequest(ctx) {
  const model = selectedModel(ctx);
  let body = requestForModel(model, ctx.requestBody);
  delete body.duration_seconds;
  let endpoint = profileFor(model).endpoint;
  let action = "audio_generation";
  if (model === MINIMAX_VOICE_CLONE_MODEL) {
    const upstreamBody = {
      audio: body.audio_url,
      custom_voice_id: body.voice_id,
      accuracy: body.accuracy,
      need_noise_reduction: body.noise_reduction,
      need_volume_normalization: body.volume_normalization,
      model: body.clone_model,
    };
    if (hasOwn(body, "reference_text")) upstreamBody.text = body.reference_text;
    body = upstreamBody;
  } else if (model === MUREKA_MODEL) {
    endpoint = MUREKA_ENDPOINTS[body.mode];
    if (body.mode === "lyrics") action = LYRICS_ACTION;
    delete body.mode;
  } else if (model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL) {
    action = "video_voice_over";
  } else if (model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL) {
    action = "stem_separation";
  } else if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) {
    action = "dubbing";
  }
  return {
    url: requestURL(ctx.baseUrl, endpoint),
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authorization(ctx),
    },
    body: body,
    action: action,
  };
}

export function parseSubmitResponse(ctx, response) {
  const body = object(response && response.body, "invalid RunningHub submission response");
  if (!trimmed(body.taskId) && trimmed(body.errorCode)) {
    return {
      taskId: "rh-rejected-" + (trimmed(ctx && ctx.publicTaskId) || utils.uuid()),
      taskData: body,
      immediate: {
        status: "FAILURE",
        reason: "RunningHub error " + trimmed(body.errorCode) + ": " + trimmed(body.errorMessage).slice(0, 300),
      },
    };
  }
  // Model API responses are top-level {taskId, status, results}; do not apply
  // the legacy RunningHub Workflow {code, data, msg} envelope here.
  const task = taskData(body, "invalid RunningHub submission response");
  if (ctx && (ctx.upstreamModel || ctx.model) === MINIMAX_VOICE_CLONE_MODEL) {
    task.model = MINIMAX_VOICE_CLONE_MODEL;
    task.custom_voice_id = requestForModel(MINIMAX_VOICE_CLONE_MODEL, ctx.requestBody).voice_id;
  }
  return { taskId: trimmed(task.taskId), taskData: task };
}

export function buildQueryRequest(ctx) {
  const taskId = trimmed(ctx.taskId);
  if (!taskId) throw new Error("task_id is required");
  return {
    url: requestURL(ctx.baseUrl, "query"),
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authorization(ctx),
    },
    body: { taskId: taskId },
  };
}

export function parseTaskResult(ctx, body) {
  const task = taskData(body, "invalid RunningHub task response");
  const status = trimmed(task.status).toUpperCase();
  if (["PENDING", "CREATE", "QUEUED", "SUBMITTED"].includes(status)) return { status: "SUBMITTED", progress: "" };
  if (["RUNNING", "PROCESSING", "IN_PROGRESS"].includes(status)) return { status: "IN_PROGRESS", progress: "" };
  if (["FAILED", "FAILURE", "ERROR", "CANCEL", "CANCELED", "CANCELLED"].includes(status)) {
    return { status: "FAILURE", progress: "100%", reason: failureReason(task) };
  }
  if (status === "SUCCESS") {
    if (ctx && (ctx.upstreamModel || ctx.model) === MINIMAX_VOICE_CLONE_MODEL) return { status: "SUCCESS", progress: "100%", reason: "" };
    if (ctx && ctx.action === LYRICS_ACTION) {
      if (lyricEntries(task).length === 0) return { status: "UNKNOWN", reason: "RunningHub success response is missing lyrics" };
      return { status: "SUCCESS", progress: "100%", reason: "" };
    }
    if (audioEntries(task).length === 0) return { status: "UNKNOWN", reason: "RunningHub success response is missing an audio result URL" };
    return { status: "SUCCESS", progress: "100%", reason: "" };
  }
  return { status: "UNKNOWN", reason: "unrecognized RunningHub task status: " + status };
}

function seedAudio15RatePerMinute(model) {
  if (model === DOUBAO_SEED_AUDIO_15_GENERATION_MODEL) return DOUBAO_SEED_AUDIO_15_GENERATION_CNY_PER_MINUTE;
  if (model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL) return DOUBAO_SEED_AUDIO_15_VOICE_OVER_CNY_PER_MINUTE;
  if (model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL) return DOUBAO_SEED_AUDIO_15_SEPARATION_CNY_PER_MINUTE;
  if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) return DOUBAO_SEED_AUDIO_15_DUBBING_CNY_PER_MINUTE;
  return 0;
}

export function extractUsage(ctx) {
  if (ctx.usagePurpose === "billing_ratios") return null;
  const model = selectedModel(ctx);
  const request = requestForModel(model, ctx.requestBody);
  let estimate;
  if (model === QWEN_MODEL) estimate = (qwenBilledCharacters(request.text) * QWEN_TTS_CNY_PER_10000_BILLED_CHARACTERS) / 10000;
  else if (model === MINIMAX_VOICE_CLONE_MODEL) estimate = MINIMAX_VOICE_CLONE_CNY_PER_CALL;
  else if (model === DOUBAO_SEED_AUDIO_MODEL) {
    const chars = Array.from(request.text_prompt).length;
    const speedFactor = 1 + request.speech_rate / 100;
    const seconds = Math.max(5, Math.ceil(chars / (2 * speedFactor)));
    estimate = seconds * DOUBAO_SEED_AUDIO_CNY_PER_SECOND;
  } else if (model === DOUBAO_SEED_AUDIO_15_GENERATION_MODEL) {
    let seconds = request.duration_seconds;
    if (seconds === undefined) {
      const chars = Array.from(request.prompt).length;
      const speedFactor = 1 + (request.speechRate || 0) / 100;
      seconds = Math.min(DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS, Math.max(5, Math.ceil(chars / (2 * speedFactor))));
    }
    estimate = (seconds / 60) * DOUBAO_SEED_AUDIO_15_GENERATION_CNY_PER_MINUTE;
  } else if (seedAudio15RatePerMinute(model) > 0) {
    estimate = (request.duration_seconds / 60) * seedAudio15RatePerMinute(model);
  } else if (model === MUREKA_MODEL) {
    estimate = request.mode === "lyrics" ? MUREKA_LYRICS_CNY_PER_CALL : request.n * MUREKA_V9_CNY_PER_SONG;
  } else {
    const rate = model === DOUBAO_TTS_MODEL ? DOUBAO_TTS_CNY_PER_1000_CHARACTERS : MINIMAX_TTS_CNY_PER_1000_CHARACTERS;
    estimate = (Array.from(request.text).length * rate) / 1000;
  }
  // Reserve the published estimate; completion replaces it with RunningHub's
  // actual CNY deduction.
  return { upstream_cny: Number(estimate.toFixed(6)) };
}

export function extractUsageOnComplete(task, result, body) {
  const model = trimmed(task && (task.upstreamModel || task.model));
  if (hasOwn(PROFILES, model)) {
    const status = String((result && result.status) || "").toUpperCase();
    if (["FAILURE", "CANCEL", "CANCELLED", "CANCELED"].includes(status)) return { upstream_cny: 0 };
    if (status !== "SUCCESS") return null;
    const cny = upstreamCNY(body);
    if (cny !== null) return { upstream_cny: cny };
    const usage = body && body.usage;
    const seconds = usage && usage.billingSeconds;
    const amountsMissing =
      usage &&
      typeof usage === "object" &&
      !Array.isArray(usage) &&
      ["consumeMoney", "thirdPartyConsumeMoney", "consumeCoins"].every(function (field) {
        return usage[field] === undefined || usage[field] === null;
      });
    const seed15Rate = seedAudio15RatePerMinute(model);
    if (
      (model !== DOUBAO_SEED_AUDIO_MODEL && seed15Rate === 0) ||
      !amountsMissing ||
      typeof seconds !== "string" ||
      !/^\d+(?:\.\d+)?$/.test(seconds)
    ) {
      return null;
    }
    const value = Number(seconds);
    const maxSeconds = seed15Rate > 0 ? DOUBAO_SEED_AUDIO_15_MAX_DURATION_SECONDS : 3600;
    if (!Number.isFinite(value) || value <= 0 || value > maxSeconds) return null;
    const fallbackCNY = seed15Rate > 0 ? (value / 60) * seed15Rate : value * DOUBAO_SEED_AUDIO_CNY_PER_SECOND;
    return { upstream_cny: Number(fallbackCNY.toFixed(6)) };
  }
  return null;
}

export function listArtifacts(task) {
  if (String((task && task.status) || "").toUpperCase() !== "SUCCESS") return [];
  return audioEntries(task.data).map(function (entry, index) {
    const desc = artifactDescriptor(entry.outputType, index);
    const artifact = { key: desc.key, type: desc.type };
    if (desc.mimeType) artifact.mimeType = desc.mimeType;
    return artifact;
  });
}

export function buildContentRequest(ctx) {
  if (String((ctx && ctx.status) || "").toUpperCase() !== "SUCCESS") throw new Error("artifact_not_found");
  const index = /^(?:audio|video|file)-(\d+)$/.exec(String(ctx.artifactKey || ""));
  if (!index) throw new Error("artifact_not_found");
  const entry = audioEntries(ctx.data)[Number(index[1])];
  if (!entry) throw new Error("artifact_not_found");
  const method = String((ctx.clientRequest && ctx.clientRequest.method) || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") throw new Error("unsupported artifact method");
  return { url: entry.url, method: method, credentialless: true };
}

function studioAudioArtifacts(ctx, data) {
  const ctxArtifacts = ctx && ctx.artifacts && typeof ctx.artifacts === "object" && !Array.isArray(ctx.artifacts) ? ctx.artifacts : null;
  if (ctxArtifacts) {
    const mapped = [];
    for (const item of Object.values(ctxArtifacts)) {
      if (!item || typeof item !== "object" || !trimmed(item.url)) continue;
      mapped.push({
        key: trimmed(item.key) || "audio-" + mapped.length,
        type: trimmed(item.type) || "audio",
        url: trimmed(item.url),
        mime_type: trimmed(item.mimeType) || trimmed(item.mime_type) || "audio/mpeg",
      });
    }
    if (mapped.length > 0) return mapped;
  }
  return audioEntries(data).map(function (entry, index) {
    const desc = artifactDescriptor(entry.outputType, index);
    return {
      key: desc.key,
      type: desc.type,
      url: entry.url,
      mime_type: desc.mimeType || "audio/mpeg",
    };
  });
}

function renderStudioAudioEnvelope(ctx, task) {
  const status = String((task && task.status) || "").toUpperCase();
  const reason = trimmed(task && task.fail_reason);
  return {
    task_id: (task && task.task_id) || "",
    status: status,
    progress: (task && task.progress) || "",
    artifacts: status === "SUCCESS" ? studioAudioArtifacts(ctx, task && task.data) : [],
    error: status === "FAILURE" || reason ? { code: "task_failed", message: reason || "RunningHub task failed" } : null,
  };
}

const MUREKA_STUDIO_CAPABILITY_TO_MODE = {
  instrumental_music: "instrumental",
  bgm: "instrumental",
  instrumental: "instrumental",
  custom_music: "song",
  song_generation: "song",
  music_generation: "song",
  song: "song",
  lyrics_generation: "lyrics",
  lyrics: "lyrics",
};

function actionForModel(model, requestBody) {
  if (model === MUREKA_MODEL && requestBody.mode === "lyrics") return LYRICS_ACTION;
  if (model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL) return "video_voice_over";
  if (model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL) return "stem_separation";
  if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) return "dubbing";
  return "audio_generation";
}

function inputURLList(items) {
  if (!Array.isArray(items)) return [];
  const urls = [];
  for (const item of items) {
    const url = typeof item === "string" ? trimmed(item) : trimmed(item && item.url);
    if (url) urls.push(url);
  }
  return urls;
}

export const native = {
  decodeSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const body = object(ctx.body.value, "request body must be an object");
    const model = trimmed(body.model);
    profileFor(model);
    const requestBody = requestForModel(model, body);
    return { kind: "submit", model: model, action: actionForModel(model, requestBody), requestBody: requestBody };
  },
  decodeStudioSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const envelope = object(ctx.body.value, "request body must be an object");
    const model = trimmed(envelope.model);
    profileFor(model);
    const inputs = envelope.inputs && typeof envelope.inputs === "object" && !Array.isArray(envelope.inputs) ? envelope.inputs : {};
    const params = envelope.params && typeof envelope.params === "object" && !Array.isArray(envelope.params) ? envelope.params : {};
    const flat = Object.assign({ model: model }, params);
    const capability = trimmed(envelope.capability);
    if (model === MUREKA_MODEL && (!hasOwn(flat, "mode") || !trimmed(flat.mode))) {
      flat.mode = MUREKA_STUDIO_CAPABILITY_TO_MODE[capability] || capability || "song";
    }
    const prompt = trimmed(envelope.prompt);
    if (prompt) {
      if (model === DOUBAO_SEED_AUDIO_MODEL && !hasOwn(flat, "text_prompt")) flat.text_prompt = prompt;
      else if (model === MINIMAX_VOICE_CLONE_MODEL) {
        if (!hasOwn(flat, "reference_text") || !trimmed(flat.reference_text)) flat.reference_text = prompt;
      } else if (
        model === DOUBAO_SEED_AUDIO_15_GENERATION_MODEL ||
        model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL ||
        model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL
      ) {
        if (!hasOwn(flat, "prompt") || !trimmed(flat.prompt)) flat.prompt = prompt;
      } else if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) {
        // video-dubbing does not accept prompt.
      } else if (model === MUREKA_MODEL) {
        if (flat.mode === "song" && !hasOwn(flat, "lyrics") && !hasOwn(flat, "prompt")) flat.prompt = prompt;
        else if (!hasOwn(flat, "prompt")) flat.prompt = prompt;
      } else if (!hasOwn(flat, "text")) {
        flat.text = prompt;
      }
    }
    const audioList = Array.isArray(inputs.audios)
      ? inputs.audios
      : Array.isArray(inputs.audio)
        ? inputs.audio
        : Array.isArray(inputs.media)
          ? inputs.media
          : [];
    const videoList = Array.isArray(inputs.videos)
      ? inputs.videos
      : Array.isArray(inputs.video)
        ? inputs.video
        : Array.isArray(inputs.media)
          ? inputs.media
          : [];
    const imageList = Array.isArray(inputs.images) ? inputs.images : Array.isArray(inputs.image) ? inputs.image : [];
    const audio = audioList.length > 0 ? audioList[0] : null;
    const audioURL = typeof audio === "string" ? trimmed(audio) : trimmed(audio && audio.url);
    const video = videoList.length > 0 ? videoList[0] : null;
    const videoURL = typeof video === "string" ? trimmed(video) : trimmed(video && video.url);
    const image = imageList.length > 0 ? imageList[0] : null;
    const imageURL = typeof image === "string" ? trimmed(image) : trimmed(image && image.url);
    if (model === MINIMAX_VOICE_CLONE_MODEL && audioURL && !hasOwn(flat, "audio_url")) {
      flat.audio_url = audioURL;
    }
    if (model === DOUBAO_SEED_AUDIO_MODEL) {
      if (hasOwn(flat, "reference_audio")) delete flat.reference_audio;
      if (audioURL && !hasOwn(flat, "audio_url") && !hasOwn(flat, "speaker")) {
        flat.audio_url = audioURL;
      }
      if (imageURL && !hasOwn(flat, "image_url") && !hasOwn(flat, "audio_url") && !hasOwn(flat, "speaker")) {
        flat.image_url = imageURL;
      }
    }
    if (model === DOUBAO_SEED_AUDIO_15_GENERATION_MODEL) {
      const refAudioList = Array.isArray(inputs.audios) ? inputs.audios : Array.isArray(inputs.audio) ? inputs.audio : [];
      const refAudioURLs = inputURLList(refAudioList);
      if (refAudioURLs.length > 0 && !hasOwn(flat, "audioUrls")) flat.audioUrls = refAudioURLs;
      if (imageURL && !hasOwn(flat, "imageUrl")) flat.imageUrl = imageURL;
    }
    if (model === DOUBAO_SEED_AUDIO_15_VOICE_OVER_MODEL) {
      if (videoURL && !hasOwn(flat, "videoUrl")) flat.videoUrl = videoURL;
      if (video && typeof video === "object" && video.duration_seconds !== undefined && !hasOwn(flat, "duration_seconds")) {
        flat.duration_seconds = video.duration_seconds;
      }
      const refAudioList = Array.isArray(inputs.audios) ? inputs.audios : Array.isArray(inputs.audio) ? inputs.audio : [];
      const refAudioURLs = inputURLList(refAudioList);
      if (refAudioURLs.length > 0 && !hasOwn(flat, "audioUrls")) flat.audioUrls = refAudioURLs;
    }
    if (model === DOUBAO_SEED_AUDIO_15_SEPARATION_MODEL) {
      const sepAudioURLs = inputURLList(audioList);
      if (sepAudioURLs.length > 0 && !hasOwn(flat, "audioUrls")) flat.audioUrls = sepAudioURLs;
      if (audio && typeof audio === "object" && audio.duration_seconds !== undefined && !hasOwn(flat, "duration_seconds")) {
        flat.duration_seconds = audio.duration_seconds;
      }
    }
    if (model === DOUBAO_SEED_AUDIO_15_DUBBING_MODEL) {
      if (videoURL && !hasOwn(flat, "videoUrl")) flat.videoUrl = videoURL;
      if (video && typeof video === "object" && video.duration_seconds !== undefined && !hasOwn(flat, "duration_seconds")) {
        flat.duration_seconds = video.duration_seconds;
      }
    }
    const requestBody = requestForModel(model, flat);
    return { kind: "submit", model: model, action: actionForModel(model, requestBody), requestBody: requestBody };
  },
  renderSubmitted: function (_ctx, task) {
    return { task_id: task.task_id || "", status: task.status || "SUBMITTED" };
  },
  renderStudioSubmitted: function (_ctx, task) {
    return {
      task_id: (task && task.task_id) || "",
      status: String((task && task.status) || "SUBMITTED").toUpperCase(),
      progress: (task && task.progress) || "",
      artifacts: [],
      error: null,
    };
  },
  renderTask: function (_ctx, task) {
    return nativeTask(task);
  },
  renderStudioTask: function (ctx, task) {
    return renderStudioAudioEnvelope(ctx, task);
  },
  error: function (_ctx, error) {
    return { code: error.code, message: error.message };
  },
};
