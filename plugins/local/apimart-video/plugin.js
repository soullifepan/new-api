// APIMart asynchronous video generation tasks.
// Public models use an -am suffix; channel model mappings select the documented
// APIMart model names. Sora is not declared here.

const RATIOS = new Set(["16:9", "9:16", "1:1", "4:3", "3:4"]);
const VIDEO_FIELDS = new Set([
  "model", "prompt", "negative_prompt", "nsfw_check", "duration", "resolution",
  "size", "aspect_ratio", "seed", "watermark", "prompt_optimizer",
  "first_frame_image", "last_frame_image", "image_urls", "image_with_roles",
  "video_urls", "audio_url", "audio_urls", "audio", "generate_audio", "generation_type",
  "prompt_extend", "metadata", "extend_from_task_id",
]);

const OMNI12_MODEL = "gemini-omni-1.2-flash-am";
const OMNI12_EXT_MODEL = "gemini-omni-1.2-flash-ext-am";
// APIMart Gold pricing verified 2026-11-06:
// https://apimart.ai/model/gemini-omni-1-2-flash
// Token Pricing: input 12 credits/M, output 96 credits/M (USD 1.2 / 9.6).
// The page publishes these resolution-based per-second estimates separately;
// use them only for reservation, never as measured tokens or the final bill.
const OMNI12_ESTIMATE_CREDITS_PER_SECOND = { "360p": 0.2, "720p": 0.6, "1080p": 0.904, "4k": 1.808 };
// APIMart official EXT price announcement supplied by the user (2026-11-07).
// Keep the existing Gold baseline and reservation duration policy; completion
// replaces the reservation with validated actual data.cost. One credit = USD 0.1.
const OMNI12_EXT_CREDITS_PER_SECOND = { "360p": 0.16, "720p": 0.24, "1080p": 0.24, "4k": 0.56 };
const OMNI12_FIELDS = ["model", "prompt", "duration", "resolution", "aspect_ratio", "image_urls", "first_frame_image", "last_frame_image", "image_with_roles", "video_urls", "omni_reference_task_type", "extend_from_task_id"];

const MUSE_MODEL = "muse-video-ext-am";
const MUSE2_MODEL = "muse-video-2-ext-am";
const KLING_V4_MODEL = "kling-v4-am";
const KLING_V4_FLASH_MODEL = "kling-v4-flash-am";
const KLING_V45_PREVIEW_MODEL = "kling-v4.5-preview-am";
const PIXVERSE_V7_MODEL = "pixverse-v7-am";
const HAPPYWAN_MODEL = "happywan-am";
const HAPPYWAN_PRIME_MODEL = "happywan-prime-am";
const MAGI2_MODEL = "magi-2-am";
// APIMart Gold price (one credit = USD 0.1):
// https://apimart.ai/model/magi-2 (0.8 credits/s, fixed 1080p).
const MAGI2_CREDITS_PER_SECOND = 0.8;
const MAGI2_RATIOS = new Set(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"]);
const MAGI2_FIELDS = new Set([
  "model", "prompt", "resolution", "duration", "seconds", "aspect_ratio",
  "generate_audio", "audio", "omni_reference_task_type", "seed", "nsfw_check",
  "image_urls", "first_frame_image", "last_frame_image", "image_with_roles",
  "video_urls", "audio_urls",
]);
// APIMart Gold prices verified 2026-11-07 (one credit = USD 0.1):
// https://apimart.ai/model/kling-4-0-flash
// Public page resolution_paid_prices (USD): 720P 0.0857144,
// 720P-input 0.0571432. Preserve their precision instead of the rounded table.
const KLING_V4_FLASH_CREDITS_PER_SECOND = [0.857144, 0.571432];
// Gold public prices verified 2026-11-05 at
// https://apimart.ai/model/kling-4-0; one AM credit is USD 0.1.
const KLING_V4_CREDITS_PER_SECOND = { "720p": [1.4, 0.84], "1080p": [2.1, 1.26] };
// APIMart Kling V4.5 Preview Gold prices (one credit = USD 0.1):
// 480p 0.5294 credits/s, 1080p 1.9853 credits/s; audio always included.
const KLING_V45_PREVIEW_CREDITS_PER_SECOND = { "480p": 0.5294, "1080p": 1.9853 };
// APIMart PixVerse V7 Gold prices (one credit = USD 0.1):
// 480p 0.288, 720p 0.568, 1080p 1.136, 2k 2.136 credits/s; audio same price.
const PIXVERSE_V7_CREDITS_PER_SECOND = { "480p": 0.288, "720p": 0.568, "1080p": 1.136, "2k": 2.136 };
// APIMart HappyWan / HappyWan Prime Gold prices (one credit = USD 0.1):
// 480p 0.429, 720p 0.8571, 1080p 1.7143 credits/s.
// Note: APIMart's live pricing table currently lists Prime 4K / 4K HDR as blank ("—");
// 4k uses a 2x 1080p conservative reservation estimate (3.4286 credits/s) and
// completion replaces the reservation with authenticated data.cost / credits_cost.
const HAPPYWAN_CREDITS_PER_SECOND = { "480p": 0.429, "720p": 0.8571, "1080p": 1.7143, "4k": 3.4286 };
// APIMart Muse Video 2.0 Ext Gold price (one credit = USD 0.1):
// Gold 0.12 credits/s ($0.012/s), List 0.15 credits/s ($0.015/s), same across
// all modes and audio settings.
const MUSE_CREDITS_PER_SECOND = 0.12;
const MUSE_TOTAL_BYTES = 100 * 1024 * 1024;
const MUSE_NON_IMAGE_BYTES = 40 * 1024 * 1024;

const H3_CONTEXT_MODEL = "minimax-h3-context-ir-am";
const H3_REGENERATION_MODEL = "minimax-h3-regeneration-am";

// Documented MiniMax-H3-Max credits. Reference-video URLs do not expose a
// trustworthy duration at submission, so reserve the documented 15-second
// total maximum; completion replaces this estimate with upstream cost.
const H3_MAX_CREDITS_PER_SECOND = { "480p": 0.3768, "768p": 0.5712, "1080p": 1.28 };
const H3_MAX_REFERENCE_IMAGE_CREDITS = 0.5712;
const H3_MAX_REFERENCE_VIDEO_CREDITS_PER_SECOND = { "480p": 0.4232, "768p": 1.1088, "1080p": 1.1936 };
const H3_MAX_REFERENCE_VIDEO_SECONDS = 15;

// Gemini Omni Flash EXT published upstream credits. Completion replaces this
// reservation with the authenticated credits_cost fact.
const GEMINI_OMNI_EXT_CREDITS = {
  "360p": { 4: 1.875, 6: 2.1875, 8: 2.5, 10: 2.8125, video: 0.5 },
  "720p": { 4: 3.125, 6: 3.75, 8: 4.375, 10: 5, video: 1 },
  "1080p": { 4: 3.125, 6: 3.75, 8: 4.375, 10: 5, video: 1 },
  "4k": { 4: 9.375, 6: 10, 8: 10.625, 10: 11.25, video: 3 },
};

// Gemini Omni Flash does not accept duration. Reserve its documented ten-second
// output ceiling and settle from the authenticated upstream credits_cost.
const GEMINI_OMNI_CREDITS_PER_SECOND = { "360p": 0.37, "720p": 1.1, "1080p": 1.65, "4k": 3.3 };

const MODELS = new Map([
  [OMNI12_MODEL, {
    upstream: "gemini-omni-1.2-flash", geminiOmni12: "standard", resolutions: ["360p", "720p", "1080p", "4k"], defaultResolution: "720p", seconds: [3, 15, 10],
    fields: new Set(OMNI12_FIELDS),
  }],
  [OMNI12_EXT_MODEL, {
    upstream: "gemini-omni-1.2-flash-ext", geminiOmni12: "ext", resolutions: ["360p", "720p", "1080p", "4k"], defaultResolution: "720p", seconds: [3, 15, 10],
    fields: new Set([...OMNI12_FIELDS, "seconds", "generation_type", "video_url", "negative_prompt", "system_prompt", "audio", "n", "watermark", "format", "output_format", "response_format", "enable_gif", "async"]),
  }],
  [KLING_V4_FLASH_MODEL, { upstream: "kling-v4-flash", klingV4: true, klingV4Flash: true, resolutions: ["720p"], seconds: [3, 20, 5] }],
  [KLING_V4_MODEL, { upstream: "kling-v4", klingV4: true, resolutions: ["720p", "1080p"], seconds: [3, 30, 5] }],
  [KLING_V45_PREVIEW_MODEL, { upstream: "kling-v4.5-preview", klingV45Preview: true, resolutions: ["480p", "1080p"], defaultResolution: "1080p", seconds: [3, 45, 5] }],
  [MAGI2_MODEL, { upstream: "magi-2", magi2: true, resolutions: ["1080p"], defaultResolution: "1080p", seconds: [4, 30, 5], fields: MAGI2_FIELDS }],
  [MUSE_MODEL, { upstream: "muse-video-ext", muse: true, resolutions: ["720p"], seconds: [4, 30, 10] }],
  [MUSE2_MODEL, { upstream: "muse-video-2-ext", muse: true, resolutions: ["720p"], seconds: [4, 30, 10] }],
  [PIXVERSE_V7_MODEL, { upstream: "pixverse-v7", pixverseV7: true, resolutions: ["480p", "720p", "1080p", "2k"], defaultResolution: "720p", seconds: [3, 60, 5] }],
  [HAPPYWAN_MODEL, { upstream: "happywan", happywan: "standard", resolutions: ["480p", "720p", "1080p"], defaultResolution: "1080p", seconds: [2, 45, 5] }],
  [HAPPYWAN_PRIME_MODEL, { upstream: "happywan-prime", happywan: "prime", resolutions: ["480p", "720p", "1080p", "4k"], defaultResolution: "1080p", seconds: [2, 45, 5] }],
  ["grok-imagine-1.5-video-am", {
    upstream: "grok-imagine-1.5-video-ext", seconds: [6, 15, 6], resolutions: ["480p", "720p"],
    ratios: new Set(["16:9", "9:16", "1:1", "3:2", "2:3"]), images: 7,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "image_urls"]),
  }],
  ["kling-3.0-turbo-am", {
    upstream: "kling-3.0-turbo", seconds: [3, 15, 5], resolutions: ["720p", "1080p"],
    ratios: new Set(["16:9", "9:16", "1:1"]), firstFrame: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "first_frame_image", "watermark"]),
  }],
  ["minimax-h3-am", {
    upstream: "MiniMax-H3", h3: "standard", seconds: [4, 15, 5], resolutions: ["768p", "2k"], defaultResolution: "2k",
    ratios: new Set(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16", "adaptive"]), images: 9, videos: 3, audios: 3,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "watermark", "first_frame_image", "last_frame_image", "image_urls", "image_with_roles", "video_urls", "audio_urls"]),
  }],
  ["minimax-h3-max-am", {
    upstream: "MiniMax-H3-Max", h3: "max", seconds: [5, 15, 5], resolutions: ["480p", "768p", "1080p"], defaultResolution: "768p",
    ratios: new Set(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16", "adaptive"]), images: 9, videos: 3, audios: 3,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "size", "ratio", "watermark", "aigc_watermark", "webhook", "first_frame_image", "last_frame_image", "image_urls", "image_with_roles", "video_url", "video_urls", "audio_url", "audio_urls"]),
  }],
  [H3_CONTEXT_MODEL, {
    upstream: "MiniMax-H3-Context-IR", h3Context: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "aspect_ratio", "first_frame_image", "last_frame_image", "image_urls", "image_with_roles", "video_urls", "audio_urls"]),
  }],
  [H3_REGENERATION_MODEL, { upstream: "MiniMax-H3-Regeneration", h3Regeneration: true, fields: new Set(["source_task_id", "nsfw_check"]) }],
  ["gemini-omni-1.1-flash-ext-am", {
    upstream: "gemini-omni-1.1-flash-ext", geminiOmni: "ext", resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "size", "generation_type", "image_urls", "video_urls"]),
  }],
  ["gemini-omni-1.1-flash-am", {
    upstream: "gemini-omni-1.1-flash", geminiOmni: "standard", resolutions: ["360p", "720p", "1080p", "4k"], defaultResolution: "720p",
    fields: new Set(["model", "prompt", "resolution", "aspect_ratio", "image_urls", "first_frame_image", "last_frame_image", "image_with_roles", "video_urls", "metadata", "extend_from_task_id"]),
  }],
  ["minimax-hailuo-2.3-am", {
    upstream: "MiniMax-Hailuo-2.3", durations: [6, 10], defaultDuration: 6, resolutions: ["768p", "1080p"], firstFrame: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "first_frame_image", "prompt_optimizer", "watermark"]),
  }],
  ["minimax-hailuo-2.3-fast-am", {
    upstream: "MiniMax-Hailuo-2.3-Fast", durations: [6, 10], defaultDuration: 6, resolutions: ["768p", "1080p"], firstFrame: true, requireFirstFrame: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "first_frame_image", "prompt_optimizer", "watermark"]),
  }],
  ["pixverse-v6-am", {
    upstream: "pixverse-v6", seconds: [1, 15, 5], resolutions: ["360p", "540p", "720p", "1080p"], defaultResolution: "540p", ratios: new Set(["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"]), images: 2, audio: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "seed", "negative_prompt", "audio", "watermark", "image_urls"]),
  }],
  ["viduq3-am", {
    upstream: "viduq3", seconds: [1, 16, 5], resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p", ratios: RATIOS, images: 2, audio: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "image_urls", "audio", "seed"]),
  }],
  ["viduq3-pro-am", {
    upstream: "viduq3-pro", seconds: [1, 16, 5], resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p", ratios: RATIOS, images: 2, audio: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "image_urls", "audio", "seed"]),
  }],
  ["viduq3-turbo-am", {
    upstream: "viduq3-turbo", seconds: [1, 16, 5], resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p", ratios: RATIOS, images: 2, audio: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "image_urls", "audio", "seed"]),
  }],
  ["viduq4-preview-am", {
    upstream: "viduq4-preview", viduQ4: true, seconds: [3, 16, 5], resolutions: ["540p", "720p", "1080p", "2k", "4k"], defaultResolution: "720p", ratios: RATIOS, images: 15, audios: 3,
    fields: new Set(["model", "prompt", "duration", "resolution", "aspect_ratio", "size", "first_frame_image", "image_urls", "image_with_roles", "audio_url", "audio_urls", "audio", "seed"]),
  }],
  ["wan2.7-am", {
    upstream: "wan2.7", seconds: [2, 15, 5], resolutions: ["720p", "1080p"], defaultResolution: "1080p", ratios: RATIOS, images: 2, videos: 1,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "image_urls", "image_with_roles", "video_urls", "audio_url", "negative_prompt", "prompt_extend", "watermark", "seed"]),
  }],
  ["wan3.0-video-am", {
    upstream: "wan3.0-video", wan3: true, seconds: [2, 30, 5], resolutions: ["480p", "720p", "1080p"], defaultResolution: "1080p", ratios: new Set(["adaptive", ...RATIOS]),
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "aspect_ratio", "image_urls", "image_with_roles", "video_urls", "audio_url", "audio_urls", "file_url", "link_url", "watermark", "audio", "seed", "generation_type"]),
  }],
  ["wan3.0-video-prime-am", {
    upstream: "wan3.0-video-prime", wan3: true, seconds: [2, 30, 5], resolutions: ["480p", "720p", "1080p"], defaultResolution: "1080p", ratios: new Set(["adaptive", ...RATIOS]),
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "aspect_ratio", "image_urls", "image_with_roles", "video_urls", "audio_url", "audio_urls", "file_url", "link_url", "watermark", "audio", "seed", "generation_type"]),
  }],
  ["happyhorse-1.0-am", {
    upstream: "happyhorse-1.0", seconds: [3, 15, 5], resolutions: ["720p", "1080p"], defaultResolution: "1080p", ratios: RATIOS, images: 9, firstFrame: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "size", "first_frame_image", "image_urls", "watermark", "seed"]),
  }],
  ["skyreels-v4-fast-am", {
    upstream: "skyreels-v4-fast", seconds: [3, 15, 5], resolutions: ["480p", "720p", "1080p"], ratios: RATIOS, images: 1, firstFrame: true,
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "first_frame_image", "image_urls", "prompt_optimizer", "watermark", "seed"]),
  }],
  ["veo3.1-fast-am", {
    upstream: "veo3.1-fast", durations: [8], defaultDuration: 8, resolutions: ["720p", "1080p", "4k"], ratios: new Set(["16:9", "9:16"]), images: 3, generationTypes: new Set(["frame", "reference"]),
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "image_urls", "generation_type"]),
  }],
  ["veo3.1-quality-am", {
    upstream: "veo3.1-quality", durations: [8], defaultDuration: 8, resolutions: ["720p", "1080p", "4k"], ratios: new Set(["16:9", "9:16"]), images: 2, generationTypes: new Set(["frame"]),
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio", "image_urls", "generation_type"]),
  }],
  ["veo3.1-lite-am", {
    upstream: "veo3.1-lite", durations: [8], defaultDuration: 8, resolutions: ["720p", "1080p", "4k"], ratios: new Set(["16:9", "9:16"]),
    fields: new Set(["model", "prompt", "nsfw_check", "duration", "resolution", "aspect_ratio"]),
  }],
]);

const SEEDANCE_FIELDS = new Set(["model", "prompt", "duration", "resolution", "size", "aspect_ratio", "generate_audio", "audio", "watermark", "nsfw_check", "seed", "output_format", "omni_reference_task_type", "image_urls", "image_with_roles", "video_urls", "audio_urls", "return_last_frame", "tools", "web_search"]);
for (const [model, resolutions, upstream] of [
  ["seedance-2.0", ["480p", "720p", "1080p", "4k"], "seedance-2.0"],
  ["seedance-2.0-fast", ["480p", "720p"], "seedance-2.0-fast"],
  ["seedance-2.0-mini", ["480p", "720p"], "seedance-2.0-mini"],
  ["seedance-2.5", ["480p", "720p", "1080p"], "seedance-2.5"],
  ["seedance-2.6", ["720p", "1080p", "4k"], "seedance-2-6"],
  ["seedance-2.6-flash", ["480p", "720p", "1080p"], "seedance-2-6-flash"],
]) MODELS.set(model + "-am", { upstream: upstream, seconds: [4, model === "seedance-2.5" || model === "seedance-2.6" || model === "seedance-2.6-flash" ? 30 : 15, 5], resolutions: resolutions, defaultResolution: "720p", fields: SEEDANCE_FIELDS });

// Estimated upstream credits per second. AM settles completed Seedance tasks in
// credits, where one credit is $0.1; completion usage replaces this estimate.
const SEEDANCE_CREDITS_PER_SECOND = {
  "seedance-2.0-am": { "480p": [0.66, 0.4], "720p": [1.42, 0.8584], "1080p": [3.544, 2.1568], "4k": [7.22, 4.4432] },
  "seedance-2.0-fast-am": { "480p": [0.3984, 0.2368], "720p": [0.856, 0.5128] },
  "seedance-2.0-mini-am": { "480p": [0.1815, 0.1105], "720p": [0.3903, 0.2376] },
  "seedance-2.5-am": { "480p": [0.9608, 0.576], "720p": [2.16, 1.296], "1080p": [3.8488, 2.2992] },
  "seedance-2.6-am": { "720p": [2.5272, 1.512], "1080p": [6.2208, 3.742], "4k": [10.1088, 6.2208] },
  "seedance-2.6-flash-am": { "480p": [0.3994, 0.2458], "720p": [0.8122, 0.4838], "1080p": [1.6326, 0.9722] },
};

const WAN3_CREDITS_PER_SECOND = {
  "wan3.0-video-am": { "480p": 0.3288, "720p": 0.6575, "1080p": 1.315 },
  "wan3.0-video-prime-am": { "480p": 0.5143, "720p": 1.0286, "1080p": 2.0571 },
};

function usageSchema(model) {
  if (model === KLING_V4_MODEL || model === KLING_V4_FLASH_MODEL || model === KLING_V45_PREVIEW_MODEL || model === MAGI2_MODEL || model === PIXVERSE_V7_MODEL || model === HAPPYWAN_MODEL || model === HAPPYWAN_PRIME_MODEL) return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  if (model === MUSE_MODEL || model === MUSE2_MODEL) return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  if (model.startsWith("wan3.0-video")) return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  if (model === H3_CONTEXT_MODEL) return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  if (model === H3_REGENERATION_MODEL || model === OMNI12_MODEL || model === OMNI12_EXT_MODEL || model.startsWith("gemini-omni-1.1-flash")) return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  if (model === "minimax-h3-am" || model === "minimax-h3-max-am") return {
    upstream_credits: { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } },
  };
  const schema = {
    seconds: { type: "number", unit: "second", description: { en: "Video generation unit price", zh: "视频生成单价" } },
    resolution: { enum: MODELS.get(model).resolutions, description: { en: "Output resolution", zh: "输出分辨率" } },
  };
  if (model === "pixverse-v6-am") schema.audio = { enum: ["off", "on"], description: { en: "Whether the paid audio track is enabled.", zh: "是否启用付费音轨。" } };
  if (model.startsWith("veo3.1-")) {
    delete schema.seconds;
    schema.requests = { type: "number", unit: "count", description: { en: "Completed video requests.", zh: "完成的视频请求次数。" } };
  }
  if (model.startsWith("seedance-")) {
    delete schema.seconds;
    delete schema.resolution;
    schema.upstream_credits = { type: "number", unit: "credit", description: { en: "AM settlement credit unit price", zh: "AM 结算积分单价" } };
  }
  return schema;
}

const schemas = {};
const examples = {};
for (const [model, spec] of MODELS) {
  schemas[model] = usageSchema(model);
  const facts = model === H3_CONTEXT_MODEL
    ? { upstream_credits: 0.167 }
    : model === H3_REGENERATION_MODEL
      ? { upstream_credits: 2.25 }
      : model === OMNI12_MODEL || model === OMNI12_EXT_MODEL || model.startsWith("gemini-omni-1.1-flash")
        ? { upstream_credits: 0 }
        : (model === "minimax-h3-am" || model === "minimax-h3-max-am")
        ? { upstream_credits: 2.856 }
        : model.startsWith("veo3.1-")
          ? { requests: 1, resolution: spec.defaultResolution || spec.resolutions[0] }
          : { seconds: spec.defaultDuration || spec.seconds[2], resolution: spec.defaultResolution || spec.resolutions[0] };
  if (model === "pixverse-v6-am") facts.audio = "off";
  if (model === KLING_V4_FLASH_MODEL) {
    examples[model] = [
      { label: "720P · 5s generation reservation", facts: { upstream_credits: 4.28572 } },
      { label: "720P-input · 3s output + 3.04s input estimate", facts: { upstream_credits: 4.000024 } },
      { label: "720P-input · 3s output / max 20s input reserve", facts: { upstream_credits: 13.142936 } },
      { label: "720P-input · auto edit max reservation", facts: { upstream_credits: 22.85728 } },
    ];
  } else if (model === KLING_V4_MODEL) {
    examples[model] = Object.entries(KLING_V4_CREDITS_PER_SECOND).flatMap(function (entry) {
      return [
        { label: entry[0].toUpperCase() + " · 5s generation reservation", facts: { upstream_credits: entry[1][0] * 5 } },
        { label: entry[0].toUpperCase() + " · 5s output + 30s input reservation", facts: { upstream_credits: Math.round(entry[1][1] * 35 * 1e8) / 1e8 } },
      ];
    });
  } else if (model === KLING_V45_PREVIEW_MODEL) {
    examples[model] = Object.entries(KLING_V45_PREVIEW_CREDITS_PER_SECOND).map(function (entry) {
      return { label: entry[0].toUpperCase() + " · 5s", facts: { upstream_credits: Math.round(entry[1] * 5 * 1e8) / 1e8 } };
    });
  } else if (model === PIXVERSE_V7_MODEL) {
    examples[model] = Object.entries(PIXVERSE_V7_CREDITS_PER_SECOND).map(function (entry) {
      return { label: entry[0].toUpperCase() + " · 5s", facts: { upstream_credits: Math.round(entry[1] * 5 * 1e8) / 1e8 } };
    });
  } else if (model === HAPPYWAN_MODEL || model === HAPPYWAN_PRIME_MODEL) {
    examples[model] = spec.resolutions.map(function (resolution) {
      return {
        label: resolution.toUpperCase() + (resolution === "4k" ? " · 5s estimate" : " · 5s"),
        facts: { upstream_credits: Math.round(HAPPYWAN_CREDITS_PER_SECOND[resolution] * 5 * 1e8) / 1e8 },
      };
    });
  } else if (model === MAGI2_MODEL) {
    examples[model] = [
      { label: "1080P · 5s", facts: { upstream_credits: 4.0 } },
      { label: "1080P · 10s", facts: { upstream_credits: 8.0 } },
    ];
  } else if (model === MUSE_MODEL || model === MUSE2_MODEL) {
    examples[model] = [
      { label: "720P · 10s", facts: { upstream_credits: Math.round(MUSE_CREDITS_PER_SECOND * 10 * 1e8) / 1e8 } },
      { label: "720P · 30s", facts: { upstream_credits: Math.round(MUSE_CREDITS_PER_SECOND * 30 * 1e8) / 1e8 } },
    ];
  } else if (model === "minimax-h3-am") {
    examples[model] = [
      { label: "768P · 5s", facts: { upstream_credits: 2.856 } },
      { label: "2K · 5s", facts: { upstream_credits: 4.572 } },
      { label: "768P · 5s · 6 images", facts: { upstream_credits: 3.0848 } },
      { label: "2K · 5s · 15s reference video", facts: { upstream_credits: 18.288 } },
    ];
  } else if (model === "minimax-h3-max-am") {
    examples[model] = [
      { label: "480P · 5s", facts: { upstream_credits: 1.884 } },
      { label: "768P · 5s", facts: { upstream_credits: 2.856 } },
      { label: "1080P · 5s", facts: { upstream_credits: 6.4 } },
      { label: "1080P · 5s · 15s reference video", facts: { upstream_credits: 24.304 } },
    ];
  } else if (model === H3_CONTEXT_MODEL) {
    examples[model] = [{ label: "Typical text request", facts: { upstream_credits: 0.1265 } }];
  } else if (model === H3_REGENERATION_MODEL) {
    examples[model] = [
      { label: "5s source", facts: { upstream_credits: 1.716 } },
      { label: "10s source", facts: { upstream_credits: 3.432 } },
    ];
  } else if (model.startsWith("seedance-")) {
    examples[model] = Object.entries(SEEDANCE_CREDITS_PER_SECOND[model]).map(function (entry) {
      return { label: entry[0] + " · 5s", facts: { upstream_credits: Math.round(entry[1][0] * 5 * 1e8) / 1e8 } };
    });
  } else if (model.startsWith("wan3.0-video")) {
    examples[model] = Object.entries(WAN3_CREDITS_PER_SECOND[model]).map(function (entry) {
      return { label: entry[0].toUpperCase() + " · 5s estimate", facts: { upstream_credits: Math.round(entry[1] * 5 * 1e8) / 1e8 } };
    });
  } else if (!examples[model]) examples[model] = [{ label: "Default", facts: facts }];
}
// Plugin API v1 allows at most sixteen display examples. The complete rate map
// above remains the reservation authority, while these cover every output tier.
examples["gemini-omni-1.1-flash-ext-am"] = Object.entries(GEMINI_OMNI_EXT_CREDITS).flatMap(function (entry) {
  const resolution = entry[0];
  const rates = entry[1];
  return [4, 6, 8, 10].map(function (duration) {
    return { label: resolution.toUpperCase() + " · " + duration + "s", facts: { upstream_credits: rates[duration] } };
  });
});
examples["gemini-omni-1.1-flash-am"] = Object.entries(GEMINI_OMNI_CREDITS_PER_SECOND).map(function (entry) {
  return { label: entry[0].toUpperCase() + " · max 10s reservation", facts: { upstream_credits: entry[1] * 10 } };
});

examples[OMNI12_MODEL] = Object.entries(OMNI12_ESTIMATE_CREDITS_PER_SECOND).map(function (entry) {
  return { label: entry[0].toUpperCase() + " · 10s reservation estimate", facts: { upstream_credits: entry[1] * 10 } };
});
examples[OMNI12_EXT_MODEL] = Object.entries(OMNI12_EXT_CREDITS_PER_SECOND).map(function (entry) {
  return { label: entry[0].toUpperCase() + " · 10s reservation estimate", facts: { upstream_credits: entry[1] * 10 } };
});

export const meta = {
  apiVersion: 1,
  key: "am-video",
  name: "AM Video",
  icon: "text:AV",
  description: { en: "Validated AM asynchronous video generation tasks.", zh: "经过逐模型校验的 AM 异步视频生成任务。" },
  version: "0.5.24",
  author: { name: "Tapcomfy" },
  fetchMode: "per_task",
  allowedHosts: ["api.apib.ai", "api.apimart.ai", "upload.apimart.ai", "cdn.apimart.ai"],
  models: Array.from(MODELS.keys()),
  usageProfiles: Array.from(MODELS.keys()).map(function (model) {
    return { models: [model], schema: schemas[model], examples: examples[model] };
  }),
  routes: [
    { method: "POST", path: "/studio/v1/tasks", type: "submit", models: Array.from(MODELS.keys()), decode: "decodeStudioSubmit", render: "renderStudioSubmitted" },
    { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderStudioTask" },
    { method: "POST", path: "/am/video/v1/seedance/assets", type: "submit", action: "asset", decode: "decodeSeedanceAssets", render: "renderSubmitted" },
  ],
};

function intRange(min, max) {
  const out = [];
  for (let i = min; i <= max; i++) out.push(i);
  return out;
}

const VIDEO_CATALOG_SPECS = {
  "kling-v4-am": {
    resolutions: ["720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["adaptive", "16:9", "9:16", "1:1", "21:9", "auto"],
    durations: [5, 3, 4, ...intRange(6, 30), -1], defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 3, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_keyframes", "image_to_video_frames_keyframes", "image_to_video_reference", "video_to_video"],
    capabilityInputSlots: {
      text_to_video: { images: { min: 0, max: 0 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: true } },
      image_to_video_frames: { images: { min: 1, max: 2 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: false } },
      image_to_video_keyframes: { images: { min: 2, max: 9 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: false } },
      image_to_video_frames_keyframes: { images: { min: 3, max: 10 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: false } },
      image_to_video_reference: { images: { min: 0, max: 10 }, videos: { min: 0, max: 5 }, audios: { min: 0, max: 3 }, text: { required: true } },
      video_to_video: { images: { min: 0, max: 10 }, videos: { min: 1, max: 1 }, audios: { min: 0, max: 0 }, text: { required: true } },
    },
    extraParams: [
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "audio_setting", type: "enum", default: "", options: ["", "origin", "auto"], label: { "en-US": "Audio Setting", "zh-CN": "音频设置" } },
    ],
  },
  "kling-v4-flash-am": {
    resolutions: ["720p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["adaptive", "16:9", "9:16", "1:1", "21:9", "auto"],
    durations: [5, 3, 4, ...intRange(6, 20), -1], defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    capabilityInputSlots: {
      text_to_video: { images: { min: 0, max: 0 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: true } },
      image_to_video_frames: { images: { min: 1, max: 1 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: false } },
      image_to_video_reference: { images: { min: 0, max: 10 }, videos: { min: 0, max: 5 }, audios: { min: 0, max: 0 }, text: { required: true } },
      video_to_video: { images: { min: 0, max: 10 }, videos: { min: 1, max: 1 }, audios: { min: 0, max: 0 }, text: { required: true } },
    },
    extraParams: [
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "audio_setting", type: "enum", default: "", options: ["", "origin", "auto"], label: { "en-US": "Audio Setting", "zh-CN": "音频设置" } },
    ],
  },
  "magi-2-am": {
    displayName: { "en-US": "MAGI-2", "zh-CN": "MAGI-2 视频" },
    resolutions: ["1080p"], defaultResolution: "1080p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"],
    durations: intRange(4, 30), defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 5, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "image_audio_to_video", "audio_to_video"],
    capabilityInputSlots: {
      text_to_video: { images: { min: 0, max: 0 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: true } },
      image_to_video_frames: { images: { min: 1, max: 2 }, videos: { min: 0, max: 0 }, audios: { min: 0, max: 0 }, text: { required: true } },
      image_to_video_reference: { images: { min: 1, max: 10 }, videos: { min: 0, max: 5 }, audios: { min: 0, max: 5 }, text: { required: true } },
      video_to_video: { images: { min: 0, max: 10 }, videos: { min: 1, max: 5 }, audios: { min: 0, max: 5 }, text: { required: true } },
      image_audio_to_video: { images: { min: 1, max: 10 }, videos: { min: 0, max: 5 }, audios: { min: 1, max: 5 }, text: { required: true } },
      audio_to_video: { images: { min: 0, max: 10 }, videos: { min: 0, max: 5 }, audios: { min: 1, max: 5 }, text: { required: true } },
    },
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "seed", type: "number", default: -1, min: -1, max: 2147483647, step: 1, label: { "en-US": "Seed", "zh-CN": "随机种子" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "muse-video-ext-am": {
    displayName: { "en-US": "Muse Video 2.0 Ext", "zh-CN": "Muse Video 2.0 Ext" },
    resolutions: ["720p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"],
    durations: [10, ...intRange(4, 9), ...intRange(11, 30)], defaultDuration: 10,
    maxImages: 10, maxVideos: 10, maxAudios: 10, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "generation_type", type: "enum", default: "", options: ["", "text_to_video", "frame", "first_last", "frames", "image_to_video", "reference", "video_to_video", "edit", "extend"], label: { "en-US": "Generation Type", "zh-CN": "生成模式" } },
      { key: "extend_from_task_id", type: "string", default: "", label: { "en-US": "Extend From Task ID", "zh-CN": "延续任务 ID" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "muse-video-2-ext-am": {
    displayName: { "en-US": "Muse Video 2.0 Ext", "zh-CN": "Muse Video 2.0 Ext" },
    resolutions: ["720p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"],
    durations: [10, ...intRange(4, 9), ...intRange(11, 30)], defaultDuration: 10,
    maxImages: 10, maxVideos: 10, maxAudios: 10, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "generation_type", type: "enum", default: "", options: ["", "text_to_video", "frame", "first_last", "frames", "image_to_video", "reference", "video_to_video", "edit", "extend"], label: { "en-US": "Generation Type", "zh-CN": "生成模式" } },
      { key: "extend_from_task_id", type: "string", default: "", label: { "en-US": "Extend From Task ID", "zh-CN": "延续任务 ID" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "kling-v4.5-preview-am": {
    displayName: { "en-US": "Kling V4.5 Preview", "zh-CN": "可灵 V4.5 Preview" },
    resolutions: ["1080p", "480p"], defaultResolution: "1080p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [5, 3, 4, ...intRange(6, 45)], defaultDuration: 5,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames"],
    extraParams: [
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "pixverse-v7-am": {
    displayName: { "en-US": "PixVerse V7", "zh-CN": "PixVerse V7" },
    resolutions: ["720p", "480p", "1080p", "2k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9", "auto"],
    durations: [5, 3, 4, ...intRange(6, 60)], defaultDuration: 5,
    maxImages: 30, maxVideos: 5, maxAudios: 5,
    capabilities: ["text_to_video", "image_to_video", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "audio", type: "boolean", default: false, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "happywan-am": {
    displayName: { "en-US": "HappyWan", "zh-CN": "HappyWan" },
    resolutions: ["1080p", "720p", "480p"], defaultResolution: "1080p",
    ratioField: "aspect_ratio", ratios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [5, -1, 2, 3, 4, ...intRange(6, 45)], defaultDuration: 5,
    maxImages: 50, maxVideos: 10, maxAudios: 10, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "audio", type: "boolean", default: true, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
    ],
  },
  "happywan-prime-am": {
    displayName: { "en-US": "HappyWan Prime", "zh-CN": "HappyWan Prime" },
    resolutions: ["1080p", "720p", "480p", "4k"], defaultResolution: "1080p",
    ratioField: "aspect_ratio", ratios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "UHD", "DCI"],
    durations: [5, -1, 2, 3, 4, ...intRange(6, 45)], defaultDuration: 5,
    maxImages: 50, maxVideos: 10, maxAudios: 10, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "dynamic_range", type: "enum", default: "sdr", options: ["sdr", "hdr"], label: { "en-US": "Dynamic Range", "zh-CN": "动态范围" } },
      { key: "audio", type: "boolean", default: true, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
    ],
  },
  "seedance-2.0-am": {
    resolutions: ["480p", "720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 3, maxAudios: 3, hasFrames: true, draftToggle: true,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "draft", "regeneration"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
    ],
  },
  "seedance-2.0-fast-am": {
    resolutions: ["480p", "720p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 3, maxAudios: 3, hasFrames: true, draftToggle: true,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "draft", "regeneration"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
    ],
  },
  "seedance-2.0-mini-am": {
    resolutions: ["480p", "720p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 3, maxAudios: 3, hasFrames: true, draftToggle: true,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "draft", "regeneration"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
    ],
  },
  "seedance-2.5-am": {
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
    durations: [-1, ...intRange(4, 30)], defaultDuration: -1,
    maxImages: 30, maxVideos: 10, maxAudios: 10, hasFrames: true, draftToggle: true,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "audio_to_video", "draft", "regeneration"],
    extraParams: [
      { key: "draft", type: "boolean", default: false, label: { "en-US": "Draft Mode (480p)", "zh-CN": "草稿模式 (480p)" } },
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
      { key: "output_format", type: "enum", default: "mp4", options: ["mp4", "mov"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
    ],
  },
  "seedance-2.6-am": {
    displayName: { "en-US": "Seedance 2.6", "zh-CN": "Seedance 2.6" },
    resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "size", ratios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [5, -1, 4, ...intRange(6, 30)], defaultDuration: 5,
    maxImages: 30, maxVideos: 10, maxAudios: 10, hasFrames: true, draftToggle: false,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "audio_to_video"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
      { key: "output_format", type: "enum", default: "mp4", options: ["mp4", "mov"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "web_search", type: "boolean", default: false, label: { "en-US": "Web Search", "zh-CN": "联网搜索" } },
    ],
  },
  "seedance-2.6-flash-am": {
    displayName: { "en-US": "Seedance 2.6 Flash", "zh-CN": "Seedance 2.6 Flash" },
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [5, -1, 4, ...intRange(6, 30)], defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 5, hasFrames: true, draftToggle: false,
    capabilities: ["text_to_video", "image_to_video_reference", "image_to_video_frames", "video_to_video", "image_audio_to_video", "audio_to_video"],
    extraParams: [
      { key: "generate_audio", type: "boolean", default: true, label: { "en-US": "Generate Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "return_last_frame", type: "boolean", default: false, label: { "en-US": "Return Last Frame", "zh-CN": "返回尾帧" } },
      { key: "output_format", type: "enum", default: "mp4", options: ["mp4", "mov"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "web_search", type: "boolean", default: false, label: { "en-US": "Web Search", "zh-CN": "联网搜索" } },
    ],
  },
  "gemini-omni-1.2-flash-am": {
    resolutions: ["720p", "360p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [10, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15], defaultDuration: 10,
    maxImages: 10, maxVideos: 1, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "extend_from_task_id", type: "string", default: "", label: { "en-US": "Extend From Task ID", "zh-CN": "延续任务 ID" } },
    ],
  },
  "gemini-omni-1.2-flash-ext-am": {
    resolutions: ["720p", "360p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["auto", "16:9", "9:16"],
    durations: [10, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15], defaultDuration: 10,
    maxImages: 10, maxVideos: 1, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [
      { key: "omni_reference_task_type", type: "enum", default: "auto", options: ["auto", "reference", "edit", "extend"], label: { "en-US": "Reference Task Type", "zh-CN": "全能参考任务类型" } },
      { key: "extend_from_task_id", type: "string", default: "", label: { "en-US": "Extend From Task ID", "zh-CN": "延续任务 ID" } },
      { key: "system_prompt", type: "string", default: "", label: { "en-US": "System Prompt", "zh-CN": "系统提示词" } },
      { key: "negative_prompt", type: "string", default: "", label: { "en-US": "Negative Prompt", "zh-CN": "负向提示词" } },
    ],
  },
  "gemini-omni-1.1-flash-ext-am": {
    resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [4, 6, 8, 10], defaultDuration: 4,
    maxImages: 3, maxVideos: 1, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [],
  },
  "gemini-omni-1.1-flash-am": {
    resolutions: ["360p", "720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [4, 6, 8, 10], defaultDuration: 4,
    maxImages: 9, maxVideos: 3, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [
      { key: "metadata_task", type: "string", default: "", label: { "en-US": "Metadata Task", "zh-CN": "元数据任务" } },
      { key: "extend_from_task_id", type: "string", default: "", label: { "en-US": "Extend From Task ID", "zh-CN": "延续任务 ID" } },
    ],
  },
  "grok-imagine-1.5-video-am": {
    resolutions: ["480p", "720p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1", "3:2", "2:3"],
    durations: intRange(6, 15), defaultDuration: 6,
    maxImages: 7, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video", "image_to_video"],
    extraParams: [],
  },
  "kling-3.0-turbo-am": {
    resolutions: ["720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 1, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video", "image_to_video"],
    extraParams: [],
  },
  "minimax-h3-am": {
    resolutions: ["2k", "768p"], defaultResolution: "768p",
    ratioField: "aspect_ratio", ratios: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16", "adaptive"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 3, maxAudios: 3, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "minimax-h3-max-am": {
    resolutions: ["768p", "480p", "1080p"], defaultResolution: "768p",
    ratioField: "aspect_ratio", ratios: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16", "adaptive"],
    durations: intRange(5, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 3, maxAudios: 3, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video"],
    extraParams: [
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
    ],
  },
  "minimax-hailuo-2.3-am": {
    resolutions: ["768p", "1080p"], defaultResolution: "768p",
    ratioField: "aspect_ratio", ratios: ["auto"],
    durations: [6, 10], defaultDuration: 6,
    maxImages: 1, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video", "image_to_video"],
    extraParams: [],
  },
  "minimax-hailuo-2.3-fast-am": {
    resolutions: ["768p", "1080p"], defaultResolution: "768p",
    ratioField: "aspect_ratio", ratios: ["auto"],
    durations: [6, 10], defaultDuration: 6,
    maxImages: 1, maxVideos: 0, maxAudios: 0,
    capabilities: ["image_to_video"],
    extraParams: [],
  },
  "pixverse-v6-am": {
    resolutions: ["360p", "540p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames"],
    extraParams: [
      { key: "audio", type: "boolean", default: false, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
    ],
  },
  "viduq4-preview-am": {
    resolutions: ["540p", "720p", "1080p", "2k", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["auto", "1:1", "9:16", "16:9", "3:4", "4:3"],
    durations: intRange(3, 16), defaultDuration: 5,
    maxImages: 15, maxVideos: 0, maxAudios: 3,
    capabilities: ["image_to_video", "image_to_video_reference"],
    extraParams: [
      { key: "audio", type: "boolean", default: true, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
    ],
  },
  "viduq3-am": {
    resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames"],
    extraParams: [
      { key: "audio", type: "boolean", default: false, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
    ],
  },
  "viduq3-pro-am": {
    resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames"],
    extraParams: [
      { key: "audio", type: "boolean", default: false, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
    ],
  },
  "viduq3-turbo-am": {
    resolutions: ["540p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames"],
    extraParams: [
      { key: "audio", type: "boolean", default: false, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
    ],
  },
  "wan2.7-am": {
    resolutions: ["720p", "1080p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 2, maxVideos: 1, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "video_to_video"],
    extraParams: [],
  },
  "wan3.0-video-am": {
    resolutions: ["1080p", "720p", "480p"], defaultResolution: "1080p",
    ratioField: "size", ratios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    durations: [5, -1, 2, 3, 4, ...intRange(6, 30)], defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 5, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "audio", type: "boolean", default: true, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
      { key: "seed", type: "number", default: 0, step: 1, label: { "en-US": "Seed", "zh-CN": "随机种子" } },
      { key: "file_url", type: "string", default: "", label: { "en-US": "File URL", "zh-CN": "参考文件 URL" } },
      { key: "link_url", type: "string", default: "", label: { "en-US": "Link URL", "zh-CN": "参考链接 URL" } },
    ],
  },
  "wan3.0-video-prime-am": {
    resolutions: ["1080p", "720p", "480p"], defaultResolution: "1080p",
    ratioField: "size", ratios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    durations: [5, -1, 2, 3, 4, ...intRange(6, 30)], defaultDuration: 5,
    maxImages: 10, maxVideos: 5, maxAudios: 5, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frames", "image_to_video_reference", "video_to_video", "audio_to_video"],
    extraParams: [
      { key: "audio", type: "boolean", default: true, label: { "en-US": "Audio", "zh-CN": "生成音频" } },
      { key: "nsfw_check", type: "boolean", default: false, label: { "en-US": "NSFW Check", "zh-CN": "安全审核" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
      { key: "seed", type: "number", default: 0, step: 1, label: { "en-US": "Seed", "zh-CN": "随机种子" } },
      { key: "file_url", type: "string", default: "", label: { "en-US": "File URL", "zh-CN": "参考文件 URL" } },
      { key: "link_url", type: "string", default: "", label: { "en-US": "Link URL", "zh-CN": "参考链接 URL" } },
    ],
  },
  "happyhorse-1.0-am": {
    resolutions: ["720p", "1080p"], defaultResolution: "720p",
    ratioField: "size", ratios: ["16:9", "9:16", "1:1"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 9, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video", "image_to_video", "image_to_video_reference"],
    extraParams: [],
  },
  "skyreels-v4-fast-am": {
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16", "1:1"],
    durations: intRange(4, 15), defaultDuration: 5,
    maxImages: 1, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video", "image_to_video"],
    extraParams: [],
  },
  "veo3.1-fast-am": {
    resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [8], defaultDuration: 8,
    maxImages: 3, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frame", "image_to_video_reference"],
    extraParams: [],
  },
  "veo3.1-quality-am": {
    resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [8], defaultDuration: 8,
    maxImages: 2, maxVideos: 0, maxAudios: 0, hasFrames: true,
    capabilities: ["text_to_video", "image_to_video_frame"],
    extraParams: [],
  },
  "veo3.1-lite-am": {
    resolutions: ["720p", "1080p", "4k"], defaultResolution: "720p",
    ratioField: "aspect_ratio", ratios: ["16:9", "9:16"],
    durations: [8], defaultDuration: 8,
    maxImages: 0, maxVideos: 0, maxAudios: 0,
    capabilities: ["text_to_video"],
    extraParams: [],
  },
};

function studioVideoCatalogModel(id) {
  let brandId = "apimart";
  let brandName = "AM Video";
  let isNew = false;
  let extraEndpoints = {};
  let rules = [];

  if (id.startsWith("seedance-")) {
    brandId = "bytedance";
    brandName = "ByteDance";
    isNew = id === "seedance-2.5-am" || id === "seedance-2.6-am" || id === "seedance-2.6-flash-am";
    extraEndpoints = { seedance_assets: "/am/video/v1/seedance/assets" };
    if (id !== "seedance-2.6-am" && id !== "seedance-2.6-flash-am") {
      rules = [
        { when: { draft: true }, lock_params: { resolution: "480p" } },
        { when: { capability: "regeneration" }, override_prompt_required: false },
      ];
    }
  } else if (id.startsWith("minimax-h3")) {
    brandId = "minimax";
    brandName = "MiniMax";
    isNew = true;
    if (id === H3_REGENERATION_MODEL) {
      rules = [{ when: { capability: "regeneration" }, override_prompt_required: false }];
    }
  } else if (id.startsWith("minimax-hailuo")) {
    brandId = "minimax";
    brandName = "MiniMax";
  } else if (id.startsWith("kling-")) {
    brandId = "kuaishou";
    brandName = "Kling";
    isNew = id.startsWith("kling-v4");
  } else if (id.startsWith("veo") || id.startsWith("gemini-omni")) {
    brandId = "google";
    brandName = "Google";
    isNew = id.includes("1.2");
  } else if (id.startsWith("vidu")) {
    brandId = "vidu";
    brandName = "Vidu";
    isNew = id.includes("q4");
  } else if (id.startsWith("wan") || id.startsWith("happywan")) {
    brandId = "alibaba";
    brandName = "Alibaba";
    isNew = id.startsWith("wan3.0") || id.startsWith("happywan");
  } else if (id.startsWith("grok-")) {
    brandId = "xai";
    brandName = "xAI";
  } else if (id.startsWith("pixverse-")) {
    brandId = "pixverse";
    brandName = "PixVerse";
    isNew = id === PIXVERSE_V7_MODEL;
  } else if (id.startsWith("skyreels-")) {
    brandId = "skyreels";
    brandName = "SkyReels";
  } else if (id.startsWith("muse-")) {
    brandId = "muse";
    brandName = "Muse";
    isNew = true;
  } else if (id === MAGI2_MODEL) {
    brandId = "sandai";
    brandName = "Sand AI";
    isNew = true;
  }

  const spec = VIDEO_CATALOG_SPECS[id] || {
    resolutions: ["720p", "1080p"],
    defaultResolution: "720p",
    ratioField: "aspect_ratio",
    ratios: ["16:9", "9:16", "1:1"],
    durations: [5, 10],
    defaultDuration: 5,
    maxImages: 9,
    maxVideos: 0,
    maxAudios: 0,
    capabilities: id === H3_CONTEXT_MODEL ? ["context_ir"] : id === H3_REGENERATION_MODEL ? ["regeneration"] : ["text_to_video", "image_to_video"],
    extraParams: [],
  };
  const draftToggle = Boolean(spec.draftToggle);
  const inputSlots = [];
  if (spec.maxImages > 0) {
    inputSlots.push({ key: "images", type: "image", required: false, min_count: 0, max_count: spec.maxImages, accept: ["image/*"] });
  }
  if (spec.hasFrames) {
    inputSlots.push(
      { key: "first_frame", type: "image", required: false, min_count: 0, max_count: 1, accept: ["image/*"] },
      { key: "last_frame", type: "image", required: false, min_count: 0, max_count: 1, accept: ["image/*"] },
    );
  }
  if (spec.maxVideos > 0) {
    inputSlots.push({ key: "videos", type: "video", required: false, min_count: 0, max_count: spec.maxVideos, accept: ["video/*"] });
  }
  if (spec.maxAudios > 0) {
    inputSlots.push({ key: "audios", type: "audio", required: false, min_count: 0, max_count: spec.maxAudios, accept: ["audio/*"] });
  }
  const params = [
    { key: spec.ratioField, type: "enum", default: spec.ratios[0], options: spec.ratios, label: { "en-US": "Aspect Ratio", "zh-CN": "画幅比例" } },
    { key: "resolution", type: "enum", default: spec.defaultResolution, options: spec.resolutions, label: { "en-US": "Resolution", "zh-CN": "分辨率" } },
    { key: "duration", type: "enum", default: spec.defaultDuration, options: spec.durations, label: { "en-US": "Duration (seconds)", "zh-CN": "时长（秒）" } },
    ...spec.extraParams,
  ];
  const canvasSlots = {
    aspect_ratio: { options: spec.ratios, default: spec.ratios[0] },
    duration: { options: spec.durations, default: spec.defaultDuration },
    draft_toggle: draftToggle,
    input_slots: inputSlots,
  };
  if (spec.capabilityInputSlots) {
    canvasSlots.capability_input_slots = spec.capabilityInputSlots;
  }
  return {
    id: id,
    display_name: spec.displayName || { "en-US": id, "zh-CN": id },
    brand_id: brandId,
    brand_name: brandName,
    kind: "video",
    protocol: "studio_task_v1",
    endpoint: "/studio/v1/tasks",
    extra_endpoints: extraEndpoints,
    is_new: isNew,
    capabilities: spec.capabilities,
    canvas_slots: canvasSlots,
    resolution_matrix: {
      strategy: "split",
      axes: {
        quality_axis: { api_field: "resolution", default: spec.defaultResolution, options: spec.resolutions },
        ratio_axis: { api_field: spec.ratioField, default: spec.ratios[0], options: spec.ratios },
        aspect_ratio_axis: { api_field: spec.ratioField, default: spec.ratios[0], options: spec.ratios },
        quantity_axis: { api_field: "duration", unit: "秒", default: spec.defaultDuration, options: spec.durations },
        duration_axis: { api_field: "duration", unit: "秒", default: spec.defaultDuration, options: spec.durations },
      },
    },
    parameters: params,
    rules: rules,
  };
}

export const studioCatalog = {
  models: meta.models.map(studioVideoCatalogModel),
};

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function publicMessage(value) {
  return text(value).replace(/\b(?:APIMart|APIB)\b/gi, "AM");
}

function object(value, message) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  return value;
}

function boolean(value, field) {
  if (typeof value !== "boolean") throw new Error(field + " must be a boolean");
  return value;
}

function integer(value, field, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(field + " must be an integer between " + minimum + " and " + maximum);
  }
  return value;
}

function normalizedResolution(value, spec) {
  const resolution = text(value || spec.defaultResolution || spec.resolutions[0]).toLowerCase();
  if (!spec.resolutions.includes(resolution)) throw new Error("unsupported resolution");
  return resolution;
}

function mediaURL(value, field, allowData) {
  const url = text(value);
  const validHTTP = /^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(url);
  const validData = allowData && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(url);
  if (!url || url.length > 14 * 1024 * 1024 || (!validHTTP && !validData)) throw new Error(field + " must be a valid media URL" + (allowData ? " or image data URL" : ""));
  return url;
}

function urlArray(value, field, maximum) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maximum) throw new Error(field + " must contain 1 to " + maximum + " URLs");
  return value.map(function (url) { return mediaURL(url, field, false); });
}

// Public references identify an owned gateway task and an item, never a raw
// provider asset id. The host checks ownership and pins the original channel.
function seedanceURL(value, field) {
  if (/^am-asset:\/\/[A-Za-z0-9_-]+\/[0-9]{1,2}$/.test(text(value))) return text(value);
  return mediaURL(value, field, false);
}

function normalizeSeedanceFinal(model, request) {
  const allowed = new Set(["model", "draft_task_id", "draft", "resolution", "output_format", "watermark", "return_last_frame"]);
  for (const field of Object.keys(request)) if (!allowed.has(field)) throw new Error("unsupported final video field: " + field);
  if (model !== "seedance-2.5-am" || request.model !== undefined && request.model !== model) throw new Error("draft requires Seedance 2.5");
  if (typeof request.draft_task_id !== "string" || !/^task_[A-Za-z0-9_-]+$/.test(request.draft_task_id)) throw new Error("draft_task_id must be a public gateway task ID");
  if (request.resolution !== undefined && request.resolution !== "1080p") throw new Error("final video requires 1080p");
  if (request.draft !== undefined && boolean(request.draft, "draft") !== false) throw new Error("draft and draft_task_id are mutually exclusive");
  const body = { model: model, draft_task_id: request.draft_task_id, resolution: "1080p" };
  if (request.output_format !== undefined) {
    if (!["mp4", "mov"].includes(request.output_format)) throw new Error("unsupported output_format");
    body.output_format = request.output_format;
  }
  for (const key of ["watermark", "return_last_frame"]) if (request[key] !== undefined) body[key] = boolean(request[key], key);
  return body;
}

function seedanceDraftOrigin(ctx, body) {
  const origin = (ctx.originTasks || []).find(function (task) { return task.taskId === body.draft_task_id; });
  if (!origin) throw new Error("draft task is not available or owned by you");
  const facts = origin.state && origin.state.seedanceDraft;
  if (!facts || facts.version !== 1 || !origin.model || !Number.isInteger(origin.createdAt) || origin.createdAt <= 0) throw new Error("trusted draft facts unavailable; upgrade the gateway and create a new draft");
  if (origin.model !== ctx.model || facts.upstreamModel !== "seedance-2.5" || facts.upstreamModel !== (ctx.upstreamModel && ctx.upstreamModel !== ctx.model ? ctx.upstreamModel : "seedance-2.5")) throw new Error("draft model does not match");
  if (origin.status !== "SUCCESS" || origin.action !== "video_generation" || facts.draft !== true) throw new Error("origin must be a successful draft video");
  const age = utils.unixNow() - origin.createdAt;
  if (age < 0 || age >= 7 * 24 * 60 * 60) throw new Error("draft has expired or has an invalid creation time");
  if (facts.duration !== -1) integer(facts.duration, "draft duration", 4, 30);
  if (!text(origin.upstreamTaskId)) throw new Error("draft upstream reference is unavailable");
  return origin;
}

function normalizeSeedance(model, request) {
  const v25 = model === "seedance-2.5-am";
  const v26Flash = model === "seedance-2.6-flash-am";
  const v26 = model === "seedance-2.6-am" || v26Flash;
  const v25Plus = v25 || v26;
  const maxImages = v26Flash ? 10 : (v25Plus ? 30 : 9);
  const maxVideos = v26Flash ? 5 : (v25Plus ? 10 : 3);
  const maxAudios = v26Flash ? 5 : (v25Plus ? 10 : 3);
  if (Object.prototype.hasOwnProperty.call(request, "draft_task_id")) {
    if (v26) throw new Error("draft mode is not supported for " + model);
    return normalizeSeedanceFinal(model, request);
  }
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) {
    if (v26 && field === "draft") throw new Error("draft mode is not supported for " + model);
    if (!v26 && field === "web_search") throw new Error("unsupported field for " + model + ": " + field);
    if (!(SEEDANCE_FIELDS.has(field) || v25 && field === "draft") || (!v25Plus && ["aspect_ratio", "audio", "watermark", "output_format", "omni_reference_task_type"].includes(field))) throw new Error("unsupported field for " + model + ": " + field);
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  const draft = request.draft === undefined ? false : boolean(request.draft, "draft");
  if (draft && request.resolution !== undefined && request.resolution !== "480p") throw new Error("draft requires 480p");
  const body = { model: model, resolution: draft ? "480p" : normalizedResolution(request.resolution, spec) };
  if (request.draft !== undefined) body.draft = draft;
  const mode = request.omni_reference_task_type === undefined ? "auto" : request.omni_reference_task_type;
  if (!["auto", "reference", "edit", "extend"].includes(mode)) throw new Error("unsupported omni_reference_task_type");
  body.duration = request.duration === undefined ? (mode === "edit" ? -1 : 5) : request.duration;
  if (!(v25Plus && body.duration === -1)) integer(body.duration, "duration", 4, v25Plus ? 30 : 15);
  if (request.size !== undefined && request.aspect_ratio !== undefined && request.size !== request.aspect_ratio) throw new Error("size and aspect_ratio conflict");
  body.size = request.size === undefined ? (request.aspect_ratio === undefined ? (v25Plus ? "adaptive" : "16:9") : request.aspect_ratio) : request.size;
  if (!["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"].includes(body.size)) throw new Error("unsupported aspect ratio");
  for (const field of ["image_urls", "video_urls", "audio_urls"]) {
    if (request[field] === undefined) continue;
    const maximum = field === "image_urls" ? maxImages : field === "video_urls" ? maxVideos : maxAudios;
    if (!Array.isArray(request[field]) || !request[field].length || request[field].length > maximum) throw new Error(field + " exceeds the model input limit");
    body[field] = request[field].map(function (url) { return seedanceURL(url, field); });
  }
  if (request.image_with_roles !== undefined) {
    const entries = request.image_with_roles;
    if (!Array.isArray(entries) || !entries.length || entries.length > (v25 ? 32 : v26 ? maxImages : 9)) throw new Error("invalid image_with_roles count");
    const counts = { first_frame: 0, last_frame: 0, reference_image: 0 };
    body.image_with_roles = entries.map(function (entry) {
      object(entry, "invalid image role entry");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; }) || !Object.prototype.hasOwnProperty.call(counts, entry.role)) throw new Error("unsupported image role");
      const role = v25 && (body.video_urls || body.audio_urls) ? "reference_image" : entry.role;
      counts[role] += 1;
      return { url: seedanceURL(entry.url, "image_with_roles.url"), role: role };
    });
    if (counts.first_frame > 1 || counts.last_frame > 1 || counts.reference_image + (body.image_urls || []).length > maxImages) throw new Error("image role count exceeds model limit");
    if (v26 && (body.image_urls || []).length + entries.length > maxImages) throw new Error("image role count exceeds model limit");
    if (v26 && counts.last_frame && !counts.first_frame) throw new Error("last_frame requires first_frame");
    if (!v25Plus && body.image_urls) throw new Error("image_urls and image_with_roles are mutually exclusive");
    if (counts.first_frame || counts.last_frame) {
      if ((!v25Plus || v26) && (body.video_urls || body.audio_urls)) throw new Error("first/last frames conflict with reference video or audio");
      if (v25Plus && body.size !== "adaptive") throw new Error("first/last-frame tasks require adaptive size");
    }
  }
  if (!v25Plus && body.audio_urls && !body.video_urls && !body.image_urls && !body.image_with_roles) throw new Error("Seedance 2.0 audio requires image or video input");
  const prompt = text(request.prompt);
  if (!prompt && (v25Plus || !(body.image_urls || body.image_with_roles || body.video_urls))) throw new Error("prompt is required");
  if (!model.includes("mini") && prompt.length > 4000) throw new Error("prompt is too long");
  if (prompt) body.prompt = prompt;
  if (request.generate_audio !== undefined && request.audio !== undefined && request.generate_audio !== request.audio) throw new Error("generate_audio and audio conflict");
  body.generate_audio = request.generate_audio === undefined ? (request.audio === undefined ? true : boolean(request.audio, "audio")) : boolean(request.generate_audio, "generate_audio");
  for (const field of ["nsfw_check", "watermark", "return_last_frame", "web_search"]) if (request[field] !== undefined) body[field] = boolean(request[field], field);
  if (request.seed !== undefined) body.seed = integer(request.seed, "seed", -1, 4294967295);
  if (request.output_format !== undefined) {
    if (!["mp4", "mov"].includes(request.output_format)) throw new Error("unsupported output_format");
    body.output_format = request.output_format;
  }
  if (request.tools !== undefined) {
    if (!Array.isArray(request.tools) || request.tools.length !== 1 || !request.tools[0] || request.tools[0].type !== "web_search" || Object.keys(request.tools[0]).length !== 1) throw new Error("only web_search is supported");
    body.tools = [{ type: "web_search" }];
  }
  if (v25Plus) {
    body.omni_reference_task_type = mode;
    if (["edit", "extend"].includes(mode) && (!body.video_urls || body.size !== "adaptive")) throw new Error("edit/extend requires reference video and adaptive size");
    if (mode === "edit" && body.duration !== -1) throw new Error("edit requires automatic duration");
  }
  return body;
}

function assetReferences(body) {
  const refs = [];
  for (const field of ["image_urls", "video_urls", "audio_urls", "image_with_roles"]) {
    for (const entry of body[field] || []) {
      const url = typeof entry === "string" ? entry : entry.url;
      if (url.startsWith("am-asset://")) {
        const id = url.slice(11).split("/")[0];
        if (!refs.includes(id)) refs.push(id);
      }
    }
  }
  return refs;
}

function normalizeAssets(request) {
  object(request, "asset request must be an object");
  if (!MODELS.has(request.model) || !request.model.startsWith("seedance-")) throw new Error("unsupported Seedance asset model");
  if (!Object.keys(request).every(function (key) { return ["model", "asset_type", "assets", "group"].includes(key); })) throw new Error("unsupported asset field; raw group identifiers are not accepted");
  if (!["Image", "Video", "Audio"].includes(request.asset_type)) throw new Error("asset_type must be Image, Video or Audio");
  if (!Array.isArray(request.assets) || !request.assets.length || request.assets.length > 20) throw new Error("assets must contain 1 to 20 entries");
  const body = { model: request.model, asset_type: request.asset_type, assets: request.assets.map(function (asset) {
    object(asset, "invalid asset");
    if (!Object.keys(asset).every(function (key) { return key === "url" || key === "name"; })) throw new Error("unsupported asset field");
    const name = text(asset.name);
    if (name.length > 128) throw new Error("asset name is too long");
    return { url: mediaURL(asset.url, "asset.url", false), name: name || "asset" };
  }) };
  if (request.group !== undefined) {
    object(request.group, "invalid group");
    if (!Object.keys(request.group).every(function (key) { return key === "name"; }) || !text(request.group.name) || text(request.group.name).length > 128) throw new Error("invalid group name");
    body.group = { name: text(request.group.name) };
  }
  return body;
}

function h3Role(entry) {
  object(entry, "image_with_roles entries must be objects");
  if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
  const aliases = { first: "first_frame", first_frame: "first_frame", last: "last_frame", last_frame: "last_frame", reference: "reference_image", reference_image: "reference_image" };
  const role = entry.role === undefined ? "reference_image" : aliases[text(entry.role).toLowerCase()];
  if (!role) throw new Error("invalid image role");
  return { url: mediaURL(entry.url, "image_with_roles.url", false), role: role };
}

function normalizeH3(model, request) {
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) {
    if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  const prompt = text(request.prompt);
  if (!prompt || prompt.length > 7000) throw new Error("prompt is required and must be at most 7000 characters");
  const body = { model: model, prompt: prompt, duration: integer(request.duration === undefined ? spec.seconds[2] : request.duration, "duration", spec.seconds[0], spec.seconds[1]), resolution: normalizedResolution(request.resolution, spec) };
  if (request.first_frame_image !== undefined) body.first_frame_image = mediaURL(request.first_frame_image, "first_frame_image", false);
  if (request.last_frame_image !== undefined) body.last_frame_image = mediaURL(request.last_frame_image, "last_frame_image", false);
  if (request.image_urls !== undefined) body.image_urls = urlArray(request.image_urls, "image_urls", 9);
  if (request.video_url !== undefined && request.video_urls !== undefined) throw new Error("video_url and video_urls are mutually exclusive");
  if (request.video_url !== undefined) body.video_urls = [mediaURL(request.video_url, "video_url", false)];
  else if (request.video_urls !== undefined) body.video_urls = urlArray(request.video_urls, "video_urls", 3);
  if (request.audio_url !== undefined && request.audio_urls !== undefined) throw new Error("audio_url and audio_urls are mutually exclusive");
  if (request.audio_url !== undefined) body.audio_urls = [mediaURL(request.audio_url, "audio_url", false)];
  else if (request.audio_urls !== undefined) body.audio_urls = urlArray(request.audio_urls, "audio_urls", 3);
  if (request.image_with_roles !== undefined) {
    if (!Array.isArray(request.image_with_roles) || !request.image_with_roles.length) throw new Error("image_with_roles must not be empty");
    body.image_with_roles = request.image_with_roles.map(h3Role);
  }
  const roles = body.image_with_roles || [];
  const firstFrames = (body.first_frame_image ? 1 : 0) + roles.filter(function (entry) { return entry.role === "first_frame"; }).length;
  const lastFrames = (body.last_frame_image ? 1 : 0) + roles.filter(function (entry) { return entry.role === "last_frame"; }).length;
  const referenceImages = (body.image_urls || []).length + roles.filter(function (entry) { return entry.role === "reference_image"; }).length;
  if (firstFrames > 1 || lastFrames > 1 || referenceImages > 9) throw new Error("invalid H3 image inputs");
  const hasFrames = firstFrames > 0 || lastFrames > 0;
  const hasReferences = referenceImages > 0 || (body.video_urls || []).length > 0 || (body.audio_urls || []).length > 0;
  if (hasFrames && hasReferences) throw new Error("frame images and reference media are mutually exclusive");
  if (body.audio_urls && !referenceImages && !(body.video_urls || []).length) throw new Error("audio_urls requires reference image or video");
  const ratioValues = [request.aspect_ratio, request.size, request.ratio].filter(function (value) { return value !== undefined; });
  if (new Set(ratioValues).size > 1) throw new Error("aspect ratio aliases conflict");
  const ratio = text(ratioValues[0] || (hasFrames || hasReferences ? "adaptive" : "16:9"));
  if (!spec.ratios.has(ratio) || (!hasFrames && !hasReferences && ratio === "adaptive")) throw new Error("invalid aspect_ratio");
  if (!hasFrames) body.aspect_ratio = ratio;
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");
  if (request.watermark !== undefined && request.aigc_watermark !== undefined && request.watermark !== request.aigc_watermark) throw new Error("watermark aliases conflict");
  const watermark = request.watermark === undefined ? request.aigc_watermark : request.watermark;
  if (watermark !== undefined) {
    if (spec.h3 === "max" && body.resolution === "1080p") throw new Error("1080p H3-Max must omit watermark");
    body.watermark = boolean(watermark, "watermark");
  }
  if (request.webhook !== undefined) body.webhook = mediaURL(request.webhook, "webhook", false);
  return body;
}

function normalizeH3Context(request) {
  object(request, "Context-IR request must be an object");
  const body = normalizeH3("minimax-h3-am", Object.assign({}, request, { model: "minimax-h3-am", resolution: "768p" }));
  delete body.resolution;
  body.model = H3_CONTEXT_MODEL;
  return body;
}

function geminiOmniExtReservationCredits(request) {
  const body = normalizeGeminiOmni("gemini-omni-1.1-flash-ext-am", request);
  const rates = GEMINI_OMNI_EXT_CREDITS[body.resolution];
  return body.video_urls ? rates.video : rates[body.duration];
}

function geminiOmniReservationCredits(request) {
  const body = normalizeGeminiOmni("gemini-omni-1.1-flash-am", request);
  return GEMINI_OMNI_CREDITS_PER_SECOND[body.resolution] * 10;
}

function h3MaxReservationCredits(request) {
  const body = normalizeH3("minimax-h3-max-am", request);
  const outputCredits = H3_MAX_CREDITS_PER_SECOND[body.resolution] * body.duration;
  const referenceImageCount = (body.image_urls || []).length + (body.image_with_roles || []).filter(function (entry) {
    return entry.role === "reference_image";
  }).length;
  const referenceImageCredits = Math.max(0, referenceImageCount - 2) * H3_MAX_REFERENCE_IMAGE_CREDITS;
  // Input URLs do not expose their media duration. Use the provider's maximum
  // total input duration and reconcile to credits_cost on completion.
  const referenceVideoCredits = (body.video_urls || []).length ? H3_MAX_REFERENCE_VIDEO_SECONDS * H3_MAX_REFERENCE_VIDEO_CREDITS_PER_SECOND[body.resolution] : 0;
  return Math.round((outputCredits + referenceImageCredits + referenceVideoCredits) * 1e8) / 1e8;
}

function normalizeH3Regeneration(request) {
  object(request, "regeneration request must be an object");
  if (!Object.keys(request).every(function (key) { return key === "model" || key === "source_task_id" || key === "nsfw_check"; })) throw new Error("unsupported regeneration field");
  if (request.model !== undefined && request.model !== H3_REGENERATION_MODEL) throw new Error("model must be " + H3_REGENERATION_MODEL);
  const sourceTaskID = text(request.source_task_id);
  if (!/^task_[A-Za-z0-9_-]+$/.test(sourceTaskID)) throw new Error("source_task_id must be a public gateway task ID");
  const body = { model: H3_REGENERATION_MODEL, source_task_id: sourceTaskID };
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");
  return body;
}

function normalizeViduQ4(model, request) {
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  if (request.size !== undefined && request.aspect_ratio !== undefined && request.size !== request.aspect_ratio) throw new Error("size and aspect_ratio conflict");

  const body = {
    model: model,
    duration: integer(request.duration === undefined ? spec.seconds[2] : request.duration, "duration", 3, 16),
    resolution: normalizedResolution(request.resolution, spec),
    audio: request.audio === undefined ? true : boolean(request.audio, "audio"),
  };
  const prompt = text(request.prompt);
  if (prompt.length > 20000) throw new Error("prompt is too long");
  if (prompt) body.prompt = prompt;

  if (request.first_frame_image !== undefined) {
    if (request.image_urls !== undefined || request.image_with_roles !== undefined || request.audio_url !== undefined || request.audio_urls !== undefined) throw new Error("first_frame_image cannot be combined with reference media");
    body.first_frame_image = mediaURL(request.first_frame_image, "first_frame_image", true);
    return body;
  }

  const images = request.image_urls === undefined ? [] : (function () {
    if (!Array.isArray(request.image_urls) || request.image_urls.length < 1 || request.image_urls.length > 15) throw new Error("image_urls must contain 1 to 15 URLs");
    return request.image_urls.map(function (url) { return mediaURL(url, "image_urls", true); });
  })();
  const roles = request.image_with_roles === undefined ? [] : request.image_with_roles.map(function (entry) {
    object(entry, "image_with_roles entries must be objects");
    if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
    const role = text(entry.role).toLowerCase();
    if (role && !["first_frame", "reference_image", "reference"].includes(role)) throw new Error("unsupported image role");
    return { url: mediaURL(entry.url, "image_with_roles.url", true), role: role === "reference" ? "reference_image" : role };
  });
  if (images.length + roles.length < 1 || images.length + roles.length > 15) throw new Error("Vidu Q4 requires 1 to 15 images");
  const audios = [];
  if (request.audio_url !== undefined) audios.push(mediaURL(request.audio_url, "audio_url", false));
  if (request.audio_urls !== undefined) audios.push.apply(audios, urlArray(request.audio_urls, "audio_urls", 3));
  if (audios.length > 3) throw new Error("audio_urls must contain at most 3 URLs");

  const firstFrames = roles.filter(function (entry) { return entry.role === "first_frame"; }).length;
  if (firstFrames > 1) throw new Error("Vidu Q4 accepts one first frame");
  const referenceMode = audios.length > 0 || roles.some(function (entry) { return entry.role === "reference_image"; }) || (firstFrames === 0 && images.length + roles.length > 1);
  if (firstFrames && (images.length || roles.length !== 1 || audios.length)) throw new Error("first frame cannot be combined with reference media");
  if (referenceMode && !prompt) throw new Error("prompt is required for reference video");
  if (!referenceMode && (images.length + roles.length !== 1 || audios.length)) throw new Error("invalid Vidu Q4 image-to-video input");
  if (images.length) body.image_urls = images;
  if (roles.length) body.image_with_roles = roles;
  if (audios.length) body.audio_urls = audios;
  if (referenceMode) {
    const ratio = text(request.aspect_ratio === undefined ? (request.size === undefined ? "16:9" : request.size) : request.aspect_ratio);
    if (!spec.ratios.has(ratio)) throw new Error("unsupported aspect ratio");
    body.aspect_ratio = ratio;
  }
  if (request.seed !== undefined) body.seed = integer(request.seed, "seed", 0, 4294967295);
  return body;
}

function normalizeWan3(model, request) {
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) {
    if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);

  const body = { model: model };
  const prompt = text(request.prompt);
  if (prompt.length > 20000) throw new Error("prompt is too long");
  const images = request.image_urls === undefined ? [] : urlArray(request.image_urls, "image_urls", 10);
  const roles = request.image_with_roles === undefined ? [] : request.image_with_roles.map(function (entry) {
    object(entry, "image_with_roles entries must be objects");
    if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
    const aliases = { reference: "reference_image", first: "first_frame", last: "last_frame" };
    const role = aliases[text(entry.role).toLowerCase()] || text(entry.role).toLowerCase();
    if (!["first_frame", "last_frame", "reference_image"].includes(role)) throw new Error("unsupported image role");
    return { url: mediaURL(entry.url, "image_with_roles.url", false), role: role };
  });
  if (images.length && roles.length) throw new Error("image_urls and image_with_roles are mutually exclusive");
  const videos = request.video_urls === undefined ? [] : urlArray(request.video_urls, "video_urls", 5);
  const audios = [];
  if (request.audio_url !== undefined) audios.push(mediaURL(request.audio_url, "audio_url", false));
  if (request.audio_urls !== undefined) audios.push.apply(audios, urlArray(request.audio_urls, "audio_urls", 5));
  if (audios.length > 5) throw new Error("audio_urls must contain at most 5 URLs");
  const fileURL = request.file_url === undefined ? "" : mediaURL(request.file_url, "file_url", false);
  const linkURL = request.link_url === undefined ? "" : mediaURL(request.link_url, "link_url", false);
  if (fileURL && linkURL) throw new Error("file_url and link_url are mutually exclusive");
  if (!prompt && !images.length && !roles.length && !videos.length && !audios.length && !fileURL && !linkURL) throw new Error("prompt or reference media is required");
  if (prompt) body.prompt = prompt;

  const frames = roles.filter(function (entry) { return entry.role === "first_frame" || entry.role === "last_frame"; });
  const references = roles.filter(function (entry) { return entry.role === "reference_image"; });
  if (frames.length > 2 || new Set(frames.map(function (entry) { return entry.role; })).size !== frames.length) throw new Error("Wan3 accepts at most one first frame and one last frame");
  if (references.length > 10) throw new Error("Wan3 accepts at most 10 reference images");
  if (frames.length && (references.length || videos.length || audios.length || fileURL || linkURL)) throw new Error("first and last frames cannot be combined with reference media");
  const generationType = request.generation_type === undefined ? "" : text(request.generation_type).toLowerCase();
  if (generationType && !["frame", "reference"].includes(generationType)) throw new Error("generation_type must be frame or reference");
  const hasReference = references.length || videos.length || audios.length || fileURL || linkURL;
  const imageFamily = generationType || (hasReference ? "reference" : "frame");
  if (imageFamily === "frame" && hasReference) throw new Error("first and last frames cannot be combined with reference media");
  if (imageFamily === "frame" && images.length > 2) throw new Error("Wan3 accepts at most two frame images");
  if (imageFamily === "reference" && images.length > 10) throw new Error("Wan3 accepts at most 10 reference images");
  if (images.length) body.image_urls = images;
  if (roles.length) body.image_with_roles = roles;
  if (videos.length) body.video_urls = videos;
  if (audios.length) body.audio_urls = audios;
  if (fileURL) body.file_url = fileURL;
  if (linkURL) body.link_url = linkURL;
  if (generationType) body.generation_type = generationType;

  const duration = request.duration === undefined ? spec.seconds[2] : request.duration;
  if (duration !== -1) integer(duration, "duration", spec.seconds[0], spec.seconds[1]);
  body.duration = duration;
  body.resolution = normalizedResolution(request.resolution, spec);
  const size = text(request.size === undefined ? (request.aspect_ratio === undefined ? "adaptive" : request.aspect_ratio) : request.size);
  if (!spec.ratios.has(size)) throw new Error("unsupported aspect ratio");
  body.size = size;
  for (const field of ["nsfw_check", "watermark", "audio"]) {
    if (request[field] !== undefined) body[field] = boolean(request[field], field);
  }
  if (request.seed !== undefined) body.seed = integer(request.seed, "seed", 0, 2147483647);
  return body;
}

function normalizeGeminiOmni12(model, request) {
  const spec = MODELS.get(model);
  const ext = spec.geminiOmni12 === "ext";
  for (const field of Object.keys(request)) if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  if (typeof request.prompt !== "string" || !text(request.prompt)) throw new Error("prompt is required");
  const resolution = request.resolution === undefined ? "720p" : text(request.resolution).toLowerCase();
  const body = { model: model, prompt: text(request.prompt), resolution: normalizedResolution(resolution === "2160p" ? "4k" : resolution, spec) };
  if (request.resolution !== undefined && !resolution) throw new Error("unsupported resolution");
  if (request.aspect_ratio !== undefined || !ext) {
    let ratio = request.aspect_ratio === undefined ? "16:9" : text(request.aspect_ratio);
    if (ext) ratio = ratio.replace("x", ":");
    if (ext && ratio === "auto") ratio = "";
    else if (!["16:9", "9:16"].includes(ratio)) {
      if (ext) throw new Error("unsupported aspect ratio");
      ratio = "16:9";
    }
    if (ratio) body.aspect_ratio = ratio;
  }
  let taskType = request.omni_reference_task_type;
  if (ext && request.generation_type !== undefined) {
    if (taskType !== undefined) throw new Error("generation_type and omni_reference_task_type are mutually exclusive");
    if (!["frame", "reference", "edit", "extend"].includes(request.generation_type)) throw new Error("unsupported generation_type");
    taskType = request.generation_type === "frame" ? "image_to_video" : request.generation_type;
  }
  if (taskType !== undefined && !["auto", "edit", "extend", "reference", "text_to_video", "image_to_video", "reference_to_video"].includes(taskType)) throw new Error("unsupported omni_reference_task_type");
  if (taskType !== undefined) body.omni_reference_task_type = taskType;
  const images = request.image_urls === undefined ? [] : urlArray(request.image_urls, "image_urls", 10);
  let first = request.first_frame_image === undefined ? "" : mediaURL(request.first_frame_image, "first_frame_image", false);
  let last = request.last_frame_image === undefined ? "" : mediaURL(request.last_frame_image, "last_frame_image", false);
  if (request.image_with_roles !== undefined) {
    if (!Array.isArray(request.image_with_roles) || request.image_with_roles.length < 1 || request.image_with_roles.length > 10) throw new Error("image_with_roles must contain 1 to 10 images");
    for (const entry of request.image_with_roles) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      if (entry.role !== undefined && typeof entry.role !== "string") throw new Error("image role must be a string");
      if (!ext && entry.role === undefined) throw new Error("image role is required");
      const url = mediaURL(entry.url, "image_with_roles.url", false);
      if (entry.role === "first_frame") {
        if (first) throw new Error("duplicate first frame");
        first = url;
      } else if (entry.role === "last_frame") {
        if (last) throw new Error("duplicate last frame");
        last = url;
      } else images.push(url);
    }
  }
  if (ext && last) throw new Error("AM Omni 1.2 EXT does not support last frame");
  if (last && !first) throw new Error("last_frame_image requires first_frame_image");
  if (images.length + (first ? 1 : 0) + (last ? 1 : 0) > 10) throw new Error("image input limit exceeded");
  if (ext && first && images.length) throw new Error("first_frame_image and image_urls are mutually exclusive");
  if (images.length) body.image_urls = images;
  if (first) body.first_frame_image = first;
  if (last) body.last_frame_image = last;
  if (ext && request.video_url !== undefined && request.video_urls !== undefined) throw new Error("video_url and video_urls are mutually exclusive");
  const videos = request.video_urls === undefined ? (ext && request.video_url !== undefined ? [mediaURL(request.video_url, "video_url", false)] : []) : urlArray(request.video_urls, "video_urls", 1);
  if (videos.length) body.video_urls = videos;
  if (request.extend_from_task_id !== undefined) {
    const taskID = text(request.extend_from_task_id);
    if (!/^task_[A-Za-z0-9_-]+$/.test(taskID)) throw new Error("extend_from_task_id must be a public gateway task ID");
    if (videos.length) throw new Error("extend_from_task_id and video_urls are mutually exclusive");
    body.extend_from_task_id = taskID;
  }
  const hasVideo = !!(videos.length || body.extend_from_task_id);
  if (ext && hasVideo && taskType === undefined) throw new Error("video input requires omni_reference_task_type");
  if ((taskType === "edit" || taskType === "extend") && !hasVideo) throw new Error("edit and extend require a source video");
  if (ext && hasVideo && (images.length > 0 || first)) throw new Error("video editing and extension cannot include images");
  if (ext && (taskType === "reference" || taskType === "reference_to_video") && !images.length) throw new Error("reference mode requires image_urls");
  const editing = hasVideo && taskType !== "extend";
  if (ext && request.seconds !== undefined && request.duration !== undefined && request.seconds !== request.duration) throw new Error("seconds and duration conflict");
  const duration = request.duration === undefined && ext ? request.seconds : request.duration;
  if (editing) {
    if (ext && duration !== undefined) throw new Error("video edit does not accept duration");
    // Standard explicitly ignores duration while editing; omit it upstream.
  } else body.duration = integer(duration === undefined ? 10 : duration, "duration", 3, taskType === "extend" || last ? 10 : 15);
  if (ext) {
    for (const field of ["negative_prompt", "system_prompt"]) {
      if (request[field] === undefined) continue;
      if (typeof request[field] !== "string") throw new Error(field + " must be a string");
      body[field] = request[field];
    }
    // Documented compatibility fields do not change the effective request.
    for (const field of ["format", "output_format", "response_format"]) if (request[field] !== undefined && request[field] !== "mp4") throw new Error(field + " must be mp4");
    for (const field of ["enable_gif", "watermark"]) if (request[field] !== undefined && request[field] !== false) throw new Error(field + " must be false");
    for (const field of ["audio", "async"]) if (request[field] !== undefined && request[field] !== true) throw new Error(field + " must be true");
    if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  }
  return body;
}

function normalizeGeminiOmni(model, request) {
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);

  const body = { model: model, resolution: normalizedResolution(request.resolution, spec) };
  const prompt = text(request.prompt);
  if (spec.geminiOmni === "ext" && request.size !== undefined && request.aspect_ratio !== undefined && text(request.size) !== text(request.aspect_ratio)) throw new Error("size and aspect_ratio conflict");
  const ratio = text(request.aspect_ratio === undefined ? (spec.geminiOmni === "ext" && request.size !== undefined ? request.size : "16:9") : request.aspect_ratio);
  if (!new Set(["16:9", "9:16"]).has(ratio)) throw new Error("unsupported aspect ratio");
  body.aspect_ratio = ratio;

  if (spec.geminiOmni === "ext") {
    if (!prompt || prompt.length > 5000) throw new Error("prompt is required and must be at most 5000 characters");
    body.prompt = prompt;
    const images = request.image_urls === undefined ? [] : urlArray(request.image_urls, "image_urls", 3);
    if (images.length && ![1, 3].includes(images.length)) throw new Error("image_urls must contain 1 or 3 URLs");
    const videos = request.video_urls === undefined ? [] : urlArray(request.video_urls, "video_urls", 1);
    const generationType = request.generation_type === undefined ? "" : text(request.generation_type);
    if (generationType && !["frame", "reference"].includes(generationType)) throw new Error("unsupported generation_type");
    if (generationType === "frame" && images.length !== 1) throw new Error("frame mode requires exactly 1 image");
    if (generationType === "reference" && ![1, 3].includes(images.length)) throw new Error("reference mode requires 1 or 3 images");
    if (images.length === 3 && generationType !== "reference") throw new Error("3 images require reference mode");
    if (images.length) body.image_urls = images;
    if (videos.length) body.video_urls = videos;
    if (videos.length && request.duration !== undefined) throw new Error("duration cannot be combined with video_urls");
    if (!videos.length) {
      const duration = request.duration === undefined ? 6 : request.duration;
      if (![4, 6, 8, 10].includes(duration)) throw new Error("unsupported duration");
      body.duration = duration;
    }
    if (generationType) body.generation_type = generationType;
    if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");
    return body;
  }

  const images = request.image_urls === undefined ? [] : urlArray(request.image_urls, "image_urls", 10);
  const first = request.first_frame_image === undefined ? "" : mediaURL(request.first_frame_image, "first_frame_image", false);
  const last = request.last_frame_image === undefined ? "" : mediaURL(request.last_frame_image, "last_frame_image", false);
  if (last && !first) throw new Error("last_frame_image requires first_frame_image");
  const roles = request.image_with_roles === undefined ? [] : request.image_with_roles.map(function (entry) {
    object(entry, "image_with_roles entries must be objects");
    if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
    const role = text(entry.role);
    if (!new Set(["first_frame", "last_frame", "reference"]).has(role)) throw new Error("unsupported image role");
    return { url: mediaURL(entry.url, "image_with_roles.url", false), role: role };
  });
  const roleFirst = roles.filter(function (entry) { return entry.role === "first_frame"; }).length;
  const roleLast = roles.filter(function (entry) { return entry.role === "last_frame"; }).length;
  if (roleFirst > 1 || roleLast > 1 || (roleLast && !roleFirst) || (first && roleFirst) || (last && roleLast)) throw new Error("invalid frame images");
  if (images.length + roles.length + (first ? 1 : 0) + (last ? 1 : 0) > 10) throw new Error("image input limit exceeded");
  const videos = request.video_urls === undefined ? [] : urlArray(request.video_urls, "video_urls", 1);
  if (request.extend_from_task_id !== undefined && videos.length) throw new Error("extend_from_task_id and video_urls are mutually exclusive");
  if (request.metadata !== undefined) {
    object(request.metadata, "metadata must be an object");
    if (!Object.keys(request.metadata).every(function (key) { return key === "task"; }) || !["text_to_video", "image_to_video", "reference_to_video", "edit", "extend"].includes(text(request.metadata.task))) throw new Error("invalid metadata.task");
    body.metadata = { task: text(request.metadata.task) };
  }
  if (!prompt && !(images.length || roles.length || first || videos.length || request.extend_from_task_id !== undefined)) throw new Error("prompt or media is required");
  if (prompt.length > 5000) throw new Error("prompt is too long");
  if (prompt) body.prompt = prompt;
  if (images.length) body.image_urls = images;
  if (first) body.first_frame_image = first;
  if (last) body.last_frame_image = last;
  if (roles.length) body.image_with_roles = roles;
  if (videos.length) body.video_urls = videos;
  if (request.extend_from_task_id !== undefined) {
    const taskID = text(request.extend_from_task_id);
    if (!/^task_[A-Za-z0-9_-]+$/.test(taskID)) throw new Error("extend_from_task_id must be a public gateway task ID");
    body.extend_from_task_id = taskID;
  }
  return body;
}

// Remote URLs carry no trustworthy media geometry or stream duration here.
// APIMart probes Flash image bounds and edit/reference format, height and total
// stream duration. Clients must also enforce each reference clip's 3s minimum:
// the documented upstream submission check does not yet reject that case.
function normalizeKlingV4(model, request, flash = model === KLING_V4_FLASH_MODEL) {
  const fields = new Set(["model", "prompt", "duration", "resolution", "aspect_ratio", "image_urls", "image_with_roles", "first_frame_image", "last_frame_image", "video_urls", "video_url", "audio_urls", "omni_reference_task_type", "audio_setting", "watermark", "audio"]);
  if (flash) {
    fields.delete("last_frame_image");
    fields.delete("audio_urls");
    fields.add("seconds");
    fields.add("size");
  }
  for (const field of Object.keys(request)) if (!fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  const taskType = request.omni_reference_task_type === undefined ? "auto" : request.omni_reference_task_type;
  if (!["auto", "reference", "edit", "extend"].includes(taskType)) throw new Error("unsupported omni_reference_task_type");
  const body = { model: model, resolution: request.resolution === undefined ? "720p" : request.resolution };
  if (!(flash ? ["720p"] : ["720p", "1080p"]).includes(body.resolution)) throw new Error("unsupported resolution");
  if (request.omni_reference_task_type !== undefined) body.omni_reference_task_type = taskType;
  for (const field of ["image_urls", "video_urls", "audio_urls"]) {
    if (request[field] !== undefined) body[field] = urlArray(request[field], field, field === "image_urls" ? 10 : field === "video_urls" ? 5 : 3);
  }
  for (const field of ["first_frame_image", "last_frame_image", "video_url"]) {
    if (request[field] !== undefined) body[field] = mediaURL(request[field], field, false);
  }
  if (request.image_with_roles !== undefined) {
    if (!Array.isArray(request.image_with_roles) || !request.image_with_roles.length || request.image_with_roles.length > 10) throw new Error("image_with_roles must contain 1 to 10 images");
    body.image_with_roles = request.image_with_roles.map(function (value) {
      const entry = object(value, "image_with_roles entries must be objects");
      if (Object.keys(entry).some(function (field) { return field !== "url" && field !== "role"; })) throw new Error("unsupported image_with_roles entry field");
      if (!(flash ? ["first_frame", "reference_image"] : ["first_frame", "last_frame", "keyframe", "middle_frame", "reference_image"]).includes(entry.role)) throw new Error("unsupported image role");
      return { url: mediaURL(entry.url, "image_with_roles", false), role: entry.role };
    });
  }
  const roles = body.image_with_roles || [];
  const videos = body.video_urls || [];
  const audios = body.audio_urls || [];
  const images = body.image_urls || [];
  const edit = taskType === "edit";
  const extend = taskType === "extend";
  if (body.video_url && !edit && !extend) throw new Error("video_url requires edit or extend");
  if (body.video_url && videos.length) throw new Error("video_url and video_urls are mutually exclusive");
  if ((edit || extend) && !(body.video_url || videos.length === 1)) throw new Error("edit and extend require exactly one input video");
  const reference = !edit && !extend && (taskType === "reference" || videos.length > 0 || audios.length > 0 || roles.some(function (entry) { return entry.role === "reference_image"; }));
  if (reference || edit) {
    if (body.first_frame_image || body.last_frame_image || roles.some(function (entry) { return entry.role !== "reference_image"; })) throw new Error("reference and edit images must be reference images");
    if (images.length + roles.length > 10) throw new Error("reference images must contain at most 10 images");
    if (images.length + roles.length + videos.length + (body.video_url ? 1 : 0) + audios.length > 15) throw new Error("reference images, videos and audios together are at most 15 files");
    if (edit && audios.length) throw new Error("audio_urls is only supported for reference generation");
  } else if (extend) {
    if (flash && (images.length || roles.length || body.first_frame_image)) throw new Error("Flash extend takes no images");
    if (images.length || audios.length || body.first_frame_image || roles.some(function (entry) { return entry.role !== "last_frame"; })) throw new Error("extend only accepts a target last frame image");
    if (roles.length + (body.last_frame_image ? 1 : 0) > 1) throw new Error("extend accepts at most one last frame");
  }
  const imageToVideo = !reference && !edit && !extend && (images.length > 0 || roles.length > 0 || !!body.first_frame_image || !!body.last_frame_image);
  if (imageToVideo) {
    const first = (images.length ? 1 : 0) + (body.first_frame_image ? 1 : 0) + roles.filter(function (entry) { return entry.role === "first_frame"; }).length;
    const last = (images.length > 1 ? 1 : 0) + (body.last_frame_image ? 1 : 0) + roles.filter(function (entry) { return entry.role === "last_frame"; }).length;
    const middle = roles.filter(function (entry) { return entry.role === "keyframe" || entry.role === "middle_frame"; }).length;
    if (flash && images.length + roles.length + (body.first_frame_image ? 1 : 0) !== 1) throw new Error("Flash image-to-video requires exactly one first frame");
    if (images.length > 2) throw new Error("image-to-video image_urls accepts at most 2 images");
    if (first !== 1) throw new Error("image-to-video requires exactly 1 first frame");
    if (last > 1 || middle > 8 || first + last + middle > 10) throw new Error("image-to-video accepts one last frame and at most 8 middle frames, 10 images total");
  }
  if (request.prompt !== undefined && typeof request.prompt !== "string") throw new Error("prompt must be a string");
  const prompt = text(request.prompt);
  if (!prompt && !imageToVideo) throw new Error("prompt is required");
  if (request.prompt !== undefined) body.prompt = prompt;
  // Editing must retain omitted duration/aspect so the provider follows input.
  const duration = flash && request.duration === null ? undefined : request.duration;
  const seconds = flash && request.seconds !== null ? request.seconds : undefined;
  if (duration !== undefined) body.duration = integer(duration, "duration", 3, flash ? 20 : 30);
  if (seconds !== undefined) {
    integer(seconds, "seconds", 3, 20);
    if (duration !== undefined && seconds !== duration) throw new Error("seconds and duration conflict");
    body.duration = seconds;
  }
  if (body.duration === undefined && !edit) body.duration = 5;
  if (flash && request.size !== undefined && request.size !== "") throw new Error("Flash does not support size; use aspect_ratio for text, reference or edit only");
  if (request.aspect_ratio !== undefined && !(flash && request.aspect_ratio === "")) {
    if (flash && imageToVideo) throw new Error("Flash image-to-video follows the first frame; omit aspect_ratio and size");
    if (extend) throw new Error("extend does not support aspect_ratio");
    if (!["16:9", "9:16", "1:1", "21:9"].includes(request.aspect_ratio) && !(reference && request.aspect_ratio === "auto")) throw new Error("unsupported aspect_ratio");
    body.aspect_ratio = request.aspect_ratio;
  }
  if (request.audio_setting !== undefined) {
    if (flash && !(reference && videos.length)) throw new Error("Flash audio_setting requires reference video");
    if (!flash && !edit && !(reference && videos.length)) throw new Error("audio_setting requires edit or reference video");
    if (!["origin", "auto"].includes(request.audio_setting)) throw new Error("unsupported audio_setting");
    body.audio_setting = request.audio_setting;
  }
  for (const field of ["watermark", "audio"]) {
    if (request[field] === undefined) continue;
    if (request[field] !== (field === "audio")) throw new Error(field + " must be " + (field === "audio"));
    body[field] = request[field];
  }
  return body;
}

const MUSE_GENERATION_TYPE_GROUPS = {
  text_to_video: "text_to_video", t2v: "text_to_video",
  frame: "frame", first_frame: "frame",
  first_last: "first_last", transition: "first_last",
  frames: "frames",
  image_to_video: "image_to_video", i2v: "image_to_video",
  reference: "reference", r2v: "reference",
  video_to_video: "video_to_video", v2v: "video_to_video",
  edit: "edit",
  extend: "extend",
};

function isMuseModel(model, upstream) {
  return model === MUSE_MODEL || model === MUSE2_MODEL || upstream === "muse-video-ext" || upstream === "muse-video-2-ext";
}

function museInlineMedia(value, field, mimePattern, allowRawBase64, maxItemBytes) {
  const item = text(value);
  if (!item) throw new Error(field + " must contain nonempty inputs");
  if (/^https?:\/\//i.test(item)) return { value: mediaURL(item, field, false), bytes: 0 };
  let encoded = item;
  if (/^data:/i.test(item)) {
    const comma = item.indexOf(",");
    if (comma < 0 || !mimePattern.test(item.slice(0, comma))) throw new Error(field + " must contain valid media Data URLs or HTTP URLs");
    encoded = item.slice(comma + 1);
  } else if (!allowRawBase64) {
    throw new Error(field + " must contain valid media Data URLs or HTTP URLs");
  }
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 === 1 || padding && encoded.length % 4 !== 0) throw new Error(field + " contains invalid base64");
  const bytes = Math.floor(encoded.length * 3 / 4) - padding;
  if (maxItemBytes && bytes > maxItemBytes) throw new Error(field + " item exceeds 40 MiB");
  return { value: item, bytes: bytes };
}

function parseMuseDuration(value, field) {
  if (typeof value === "number") return integer(value, field, 4, 30);
  if (typeof value === "string" && /^\d+s?$/.test(value)) {
    const parsed = Number(value.endsWith("s") ? value.slice(0, -1) : value);
    return integer(parsed, field, 4, 30);
  }
  throw new Error(field + " must be an integer between 4 and 30 seconds");
}

function normalizeMuse(model, request) {
  const fields = new Set([
    "model", "nsfw_check", "prompt", "image_urls", "video_urls", "audio_urls", "document_urls",
    "generation_type", "video_mode", "first_frame_image", "last_frame_image", "image_with_roles",
    "extend_from_task_id", "aspect_ratio", "size", "n", "duration", "seconds", "duration_seconds",
    "resolution", "output_format", "generate_audio", "with_audio", "audio", "webhook", "language",
  ]);
  for (const field of Object.keys(request)) if (!fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  const prompt = text(request.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");

  let duration;
  for (const field of ["duration", "seconds", "duration_seconds"]) {
    if (request[field] === undefined) continue;
    const parsed = parseMuseDuration(request[field], field);
    if (duration !== undefined && duration !== parsed) throw new Error("duration fields conflict");
    duration = parsed;
  }
  if (duration === undefined) duration = 10;

  let resolution = "720p";
  if (request.resolution !== undefined) {
    if (request.resolution !== "720p" && request.resolution !== "auto") throw new Error("resolution must be 720p or auto");
    resolution = request.resolution;
  }

  const body = { model: model, prompt: prompt, n: 1, duration: duration, resolution: resolution };
  if (request.output_format !== undefined) {
    if (request.output_format !== "mp4") throw new Error("output_format must be mp4");
    body.output_format = "mp4";
  }
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");

  let audioValue;
  for (const field of ["generate_audio", "with_audio", "audio"]) {
    if (request[field] === undefined) continue;
    const parsed = boolean(request[field], field);
    if (audioValue !== undefined && audioValue !== parsed) throw new Error("audio flags conflict");
    audioValue = parsed;
  }
  if (audioValue !== undefined) body.generate_audio = audioValue;

  const ratios = new Set(["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"]);
  if (request.aspect_ratio !== undefined && request.aspect_ratio !== "auto" && !ratios.has(request.aspect_ratio)) throw new Error("unsupported aspect_ratio");
  if (request.size !== undefined && request.size !== "auto" && !ratios.has(request.size) && !/^[1-9]\d{1,4}x[1-9]\d{1,4}$/.test(String(request.size))) throw new Error("unsupported size");
  if (request.aspect_ratio !== undefined && request.aspect_ratio !== "auto") body.aspect_ratio = request.aspect_ratio;
  else if (request.size !== undefined && request.size !== "auto") {
    if (ratios.has(request.size)) body.aspect_ratio = request.size;
    else body.size = request.size;
  }

  let modeGroup = "";
  if (request.generation_type !== undefined) {
    if (typeof request.generation_type !== "string" || !MUSE_GENERATION_TYPE_GROUPS[request.generation_type]) throw new Error("unsupported generation_type");
    modeGroup = MUSE_GENERATION_TYPE_GROUPS[request.generation_type];
    body.generation_type = request.generation_type;
  }
  if (request.video_mode !== undefined) {
    if (typeof request.video_mode !== "string" || !MUSE_GENERATION_TYPE_GROUPS[request.video_mode]) throw new Error("unsupported video_mode");
    const vmGroup = MUSE_GENERATION_TYPE_GROUPS[request.video_mode];
    if (modeGroup && modeGroup !== vmGroup) throw new Error("generation_type and video_mode conflict");
    modeGroup = vmGroup;
    if (!body.generation_type) body.generation_type = request.video_mode;
  }

  let totalBytes = 0;
  let totalAttachments = 0;
  let imageCount = 0;
  let firstFrameCount = 0;
  let lastFrameCount = 0;

  if (request.first_frame_image !== undefined) {
    const item = museInlineMedia(request.first_frame_image, "first_frame_image", /^data:image\/[a-z0-9.+-]+;base64$/i, false, 0);
    totalBytes += item.bytes;
    body.first_frame_image = item.value;
    totalAttachments += 1;
    imageCount += 1;
    firstFrameCount += 1;
  }
  if (request.last_frame_image !== undefined) {
    const item = museInlineMedia(request.last_frame_image, "last_frame_image", /^data:image\/[a-z0-9.+-]+;base64$/i, false, 0);
    totalBytes += item.bytes;
    body.last_frame_image = item.value;
    totalAttachments += 1;
    imageCount += 1;
    lastFrameCount += 1;
  }
  if (request.image_urls !== undefined) {
    if (!Array.isArray(request.image_urls) || request.image_urls.length > 10) throw new Error("image_urls must contain at most 10 images");
    body.image_urls = request.image_urls.map(function (value) {
      const item = museInlineMedia(value, "image_urls", /^data:image\/[a-z0-9.+-]+;base64$/i, true, 0);
      totalBytes += item.bytes;
      return item.value;
    });
    totalAttachments += body.image_urls.length;
    imageCount += body.image_urls.length;
  }
  if (request.image_with_roles !== undefined) {
    if (!Array.isArray(request.image_with_roles) || !request.image_with_roles.length || request.image_with_roles.length > 10) throw new Error("image_with_roles must contain 1 to 10 entries");
    body.image_with_roles = request.image_with_roles.map(function (entry) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      const role = text(entry.role).toLowerCase();
      const canonical = role === "reference" ? "reference_image" : role;
      if (!["first_frame", "last_frame", "reference_image"].includes(canonical)) throw new Error("unsupported image role");
      if (canonical === "first_frame") firstFrameCount += 1;
      if (canonical === "last_frame") lastFrameCount += 1;
      const item = museInlineMedia(entry.url, "image_with_roles.url", /^data:image\/[a-z0-9.+-]+;base64$/i, true, 0);
      totalBytes += item.bytes;
      return { url: item.value, role: canonical };
    });
    totalAttachments += body.image_with_roles.length;
    imageCount += body.image_with_roles.length;
  }
  if (firstFrameCount > 1 || lastFrameCount > 1) throw new Error("Muse accepts at most one first frame and one last frame");
  if (lastFrameCount > 0 && firstFrameCount === 0) throw new Error("last_frame_image requires first_frame_image");

  let videoCount = 0;
  if (request.video_urls !== undefined) {
    if (!Array.isArray(request.video_urls) || !request.video_urls.length || request.video_urls.length > 10) throw new Error("video_urls must contain 1 to 10 videos");
    body.video_urls = request.video_urls.map(function (value) {
      const item = museInlineMedia(value, "video_urls", /^data:video\/[a-z0-9.+-]+;base64$/i, false, MUSE_NON_IMAGE_BYTES);
      totalBytes += item.bytes;
      return item.value;
    });
    totalAttachments += body.video_urls.length;
    videoCount += body.video_urls.length;
  }
  if (request.audio_urls !== undefined) {
    if (!Array.isArray(request.audio_urls) || !request.audio_urls.length || request.audio_urls.length > 10) throw new Error("audio_urls must contain 1 to 10 audios");
    body.audio_urls = request.audio_urls.map(function (value) {
      const item = museInlineMedia(value, "audio_urls", /^data:audio\/[a-z0-9.+-]+;base64$/i, false, MUSE_NON_IMAGE_BYTES);
      totalBytes += item.bytes;
      return item.value;
    });
    totalAttachments += body.audio_urls.length;
  }
  if (request.document_urls !== undefined) {
    if (!Array.isArray(request.document_urls) || !request.document_urls.length || request.document_urls.length > 10) throw new Error("document_urls must contain 1 to 10 documents");
    body.document_urls = request.document_urls.map(function (value) {
      const item = museInlineMedia(value, "document_urls", /^data:application\/pdf;base64$/i, false, MUSE_NON_IMAGE_BYTES);
      totalBytes += item.bytes;
      return item.value;
    });
    totalAttachments += body.document_urls.length;
  }
  if (request.extend_from_task_id !== undefined) {
    const taskID = text(request.extend_from_task_id);
    if (!/^task_[A-Za-z0-9_-]+$/.test(taskID)) throw new Error("extend_from_task_id must be a public gateway task ID");
    if (videoCount > 0) throw new Error("extend_from_task_id and video_urls are mutually exclusive");
    body.extend_from_task_id = taskID;
    totalAttachments += 1;
    videoCount += 1;
  }

  if (totalAttachments > 10) throw new Error("Muse accepts at most 10 attachments in total");
  if (totalBytes > MUSE_TOTAL_BYTES) throw new Error("Muse attachments total raw bytes exceeds 100 MiB");

  if (modeGroup === "text_to_video" && totalAttachments > 0) throw new Error("text_to_video cannot include attachments");
  if (modeGroup === "frame" && (imageCount !== 1 || videoCount > 0)) throw new Error("frame mode requires exactly 1 image");
  if (modeGroup === "first_last" && (imageCount < 2 || videoCount > 0)) throw new Error("first_last mode requires at least 2 images");
  if ((modeGroup === "frames" || modeGroup === "image_to_video") && (imageCount < 1 || videoCount > 0)) throw new Error(modeGroup + " requires at least 1 image");
  if (modeGroup === "reference" && totalAttachments < 1) throw new Error("reference mode requires at least 1 attachment");
  if ((modeGroup === "video_to_video" || modeGroup === "edit" || modeGroup === "extend") && videoCount < 1) throw new Error(modeGroup + " requires a source video");

  if (request.webhook !== undefined) body.webhook = mediaURL(request.webhook, "webhook", false);
  if (request.language !== undefined) {
    if (!["zh", "en", "ja", "ko", "ru", "fr", "de", "id", "pt", "es"].includes(request.language)) throw new Error("unsupported language");
    body.language = request.language;
  }
  return body;
}

function museTaskCredits(data) {
  // Accept either authenticated cost field, never infer a missing value as zero.
  // Match the existing AM $100 safety ceiling; this is not a unit price.
  const cost = data.cost;
  const credits = data.credits_cost;
  if (cost !== undefined && (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 100)) throw new Error("AM completed Muse task has invalid cost");
  if (credits !== undefined && (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0 || credits > 1000)) throw new Error("AM completed Muse task has invalid credits_cost");
  if (cost === undefined && credits === undefined) throw new Error("AM completed Muse task is missing cost");
  if (cost !== undefined && credits !== undefined && Math.abs(credits - cost * 10) > 0.00001) throw new Error("AM cost and credits_cost disagree");
  return Math.round((credits === undefined ? cost * 10 : credits) * 1e8) / 1e8;
}

function normalizeMagi2(model, request) {
  const spec = MODELS.get(model);
  for (const field of Object.keys(request)) {
    if (!spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  if (typeof request.prompt !== "string") throw new Error("prompt is required");
  const prompt = text(request.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (prompt.length > 15000) throw new Error("prompt must be at most 15000 characters");

  if (request.duration !== undefined && request.seconds !== undefined && request.duration !== request.seconds) {
    throw new Error("seconds and duration conflict");
  }
  const rawDuration = request.duration === undefined ? (request.seconds === undefined ? 5 : request.seconds) : request.duration;
  const duration = integer(rawDuration, "duration", 4, 30);
  const resolution = normalizedResolution(request.resolution, spec);

  const taskType = request.omni_reference_task_type === undefined ? "auto" : text(request.omni_reference_task_type);
  if (!["auto", "reference"].includes(taskType)) throw new Error("unsupported omni_reference_task_type");

  const firstFrame = request.first_frame_image === undefined ? "" : mediaURL(request.first_frame_image, "first_frame_image", false);
  const lastFrame = request.last_frame_image === undefined ? "" : mediaURL(request.last_frame_image, "last_frame_image", false);
  const images = request.image_urls === undefined ? [] : urlArray(request.image_urls, "image_urls", 10);
  const roles = request.image_with_roles === undefined ? [] : (function () {
    if (!Array.isArray(request.image_with_roles) || request.image_with_roles.length < 1 || request.image_with_roles.length > 10) {
      throw new Error("image_with_roles must contain 1 to 10 entries");
    }
    return request.image_with_roles.map(function (entry) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      const role = text(entry.role);
      if (!["first_frame", "last_frame", "reference_image"].includes(role)) throw new Error("unsupported image role");
      return { url: mediaURL(entry.url, "image_with_roles.url", false), role: role };
    });
  })();
  const videos = request.video_urls === undefined ? [] : urlArray(request.video_urls, "video_urls", 5);
  const audios = request.audio_urls === undefined ? [] : urlArray(request.audio_urls, "audio_urls", 5);

  const hasReferenceRole = roles.some(function (entry) { return entry.role === "reference_image"; });
  const isReference = taskType === "reference" || videos.length > 0 || audios.length > 0 || hasReferenceRole;
  const isFrames = !isReference && (images.length > 0 || roles.length > 0 || !!firstFrame || !!lastFrame);

  if (isReference) {
    if (firstFrame || lastFrame || roles.some(function (entry) { return entry.role !== "reference_image"; })) {
      throw new Error("reference mode images must be reference_image");
    }
    if (images.length + roles.length > 10) throw new Error("reference images must contain at most 10 images");
  } else if (isFrames) {
    if (images.length > 2) throw new Error("image_urls accepts at most 2 images in first/last-frame mode");
    const firstCount = (firstFrame ? 1 : 0) + (images.length >= 1 ? 1 : 0) + roles.filter(function (entry) { return entry.role === "first_frame"; }).length;
    const lastCount = (lastFrame ? 1 : 0) + (images.length >= 2 ? 1 : 0) + roles.filter(function (entry) { return entry.role === "last_frame"; }).length;
    if (firstCount !== 1 || lastCount > 1) throw new Error("first/last-frame mode requires 1 first frame and at most 1 last frame");
  }

  const aspectRatio = request.aspect_ratio === undefined ? "16:9" : text(request.aspect_ratio);
  if (!MAGI2_RATIOS.has(aspectRatio)) throw new Error("unsupported aspect_ratio");
  if (isFrames && aspectRatio === "21:9") throw new Error("21:9 aspect_ratio is not supported in first/last-frame mode");

  if (request.generate_audio !== undefined && request.audio !== undefined && request.generate_audio !== request.audio) {
    throw new Error("generate_audio and audio conflict");
  }
  const generateAudio = request.generate_audio === undefined
    ? (request.audio === undefined ? true : boolean(request.audio, "audio"))
    : boolean(request.generate_audio, "generate_audio");

  const body = {
    model: model,
    prompt: prompt,
    resolution: resolution,
    duration: duration,
    generate_audio: generateAudio,
  };
  if (aspectRatio !== "auto") body.aspect_ratio = aspectRatio;
  if (request.omni_reference_task_type !== undefined) body.omni_reference_task_type = taskType;
  if (request.seed !== undefined && request.seed !== -1) body.seed = integer(request.seed, "seed", 0, 2147483647);
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");
  if (firstFrame) body.first_frame_image = firstFrame;
  if (lastFrame) body.last_frame_image = lastFrame;
  if (images.length) body.image_urls = images;
  if (roles.length) body.image_with_roles = roles;
  if (videos.length) body.video_urls = videos;
  if (audios.length) body.audio_urls = audios;
  return body;
}

function normalizeKlingV45Preview(model, request) {
  const fields = new Set(["model", "prompt", "duration", "seconds", "resolution", "aspect_ratio", "image_urls", "first_frame_image", "last_frame_image", "image_with_roles", "nsfw_check"]);
  for (const field of Object.keys(request)) if (!fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);
  if (typeof request.prompt !== "string" || !text(request.prompt)) throw new Error("prompt is required");
  const prompt = text(request.prompt);

  if (request.duration !== undefined && request.seconds !== undefined && request.duration !== request.seconds) {
    throw new Error("seconds and duration conflict");
  }
  const rawDuration = request.duration === undefined ? (request.seconds === undefined ? 5 : request.seconds) : request.duration;
  const duration = integer(rawDuration, "duration", 3, 45);
  const resolution = normalizedResolution(request.resolution, MODELS.get(model));

  const body = { model: model, prompt: prompt, duration: duration, resolution: resolution };
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");

  const hasImageURLs = request.image_urls !== undefined;
  const hasFrameFields = request.first_frame_image !== undefined || request.last_frame_image !== undefined;
  const hasRoles = request.image_with_roles !== undefined;
  if ([hasImageURLs, hasFrameFields, hasRoles].filter(Boolean).length > 1) {
    throw new Error("image_urls, first/last_frame_image, and image_with_roles are mutually exclusive");
  }

  let isImageToVideo = false;
  if (hasImageURLs) {
    body.image_urls = urlArray(request.image_urls, "image_urls", 2);
    isImageToVideo = true;
  } else if (hasFrameFields) {
    if (request.first_frame_image !== undefined) body.first_frame_image = mediaURL(request.first_frame_image, "first_frame_image", false);
    if (request.last_frame_image !== undefined) {
      if (!body.first_frame_image) throw new Error("last_frame_image requires first_frame_image");
      body.last_frame_image = mediaURL(request.last_frame_image, "last_frame_image", false);
    }
    isImageToVideo = true;
  } else if (hasRoles) {
    if (!Array.isArray(request.image_with_roles) || !request.image_with_roles.length || request.image_with_roles.length > 2) {
      throw new Error("image_with_roles must contain 1 or 2 entries");
    }
    let firstCount = 0;
    let lastCount = 0;
    body.image_with_roles = request.image_with_roles.map(function (entry) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      if (entry.role !== "first_frame" && entry.role !== "last_frame") throw new Error("unsupported image role");
      if (entry.role === "first_frame") firstCount += 1;
      if (entry.role === "last_frame") lastCount += 1;
      return { url: mediaURL(entry.url, "image_with_roles.url", false), role: entry.role };
    });
    if (firstCount !== 1 || lastCount > 1) throw new Error("image_with_roles requires 1 first_frame and at most 1 last_frame");
    isImageToVideo = true;
  }

  if (!isImageToVideo) {
    const ratio = text(request.aspect_ratio === undefined ? "16:9" : request.aspect_ratio);
    if (!["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"].includes(ratio)) throw new Error("unsupported aspect_ratio");
    body.aspect_ratio = ratio;
  }
  return body;
}

function normalizePixverseV7(model, request) {
  const fields = new Set(["model", "prompt", "duration", "resolution", "aspect_ratio", "audio", "nsfw_check", "image_urls", "image_references", "video_references", "audio_references"]);
  for (const field of Object.keys(request)) if (!fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);

  const duration = integer(request.duration === undefined ? 5 : request.duration, "duration", 3, 60);
  const resolution = normalizedResolution(request.resolution, MODELS.get(model));
  const audio = request.audio === undefined ? false : boolean(request.audio, "audio");
  const body = { model: model, duration: duration, resolution: resolution, audio: audio };
  if (request.nsfw_check !== undefined) body.nsfw_check = boolean(request.nsfw_check, "nsfw_check");

  const refNames = new Set();
  function parseRefArray(raw, field, maxCount) {
    if (!Array.isArray(raw) || !raw.length || raw.length > maxCount) throw new Error(field + " must contain 1 to " + maxCount + " entries");
    return raw.map(function (entry) {
      object(entry, field + " entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "ref_name"; })) throw new Error("unsupported " + field + " field");
      const out = { url: mediaURL(entry.url, field + ".url", false) };
      if (entry.ref_name !== undefined) {
        if (typeof entry.ref_name !== "string" || !entry.ref_name || /[\s@]/.test(entry.ref_name)) throw new Error("invalid ref_name");
        if (refNames.has(entry.ref_name)) throw new Error("duplicate ref_name: " + entry.ref_name);
        refNames.add(entry.ref_name);
        out.ref_name = entry.ref_name;
      }
      return out;
    });
  }

  const hasSingleImage = request.image_urls !== undefined;
  const hasImageRefs = request.image_references !== undefined;
  const hasVideoRefs = request.video_references !== undefined;
  const hasAudioRefs = request.audio_references !== undefined;
  const hasFusion = hasImageRefs || hasVideoRefs || hasAudioRefs;

  if (hasSingleImage && hasFusion) throw new Error("image_urls cannot be combined with fusion references");
  if (hasSingleImage) body.image_urls = urlArray(request.image_urls, "image_urls", 1);
  if (hasImageRefs) body.image_references = parseRefArray(request.image_references, "image_references", 30);
  if (hasVideoRefs) body.video_references = parseRefArray(request.video_references, "video_references", 5);
  if (hasAudioRefs) body.audio_references = parseRefArray(request.audio_references, "audio_references", 5);

  const isAudioOnlyFusion = !hasSingleImage && !hasImageRefs && !hasVideoRefs && hasAudioRefs;
  const isVisualFusion = hasImageRefs || hasVideoRefs;
  const isTextOnly = !hasSingleImage && !hasFusion;

  if (request.prompt !== undefined && typeof request.prompt !== "string") throw new Error("prompt must be a string");
  const prompt = text(request.prompt);
  if ((isTextOnly || isVisualFusion) && !prompt) throw new Error("prompt is required");
  if (prompt) body.prompt = prompt;

  const fixedRatios = new Set(["16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"]);
  if (isTextOnly || isAudioOnlyFusion) {
    const ratio = text(request.aspect_ratio === undefined ? "16:9" : request.aspect_ratio);
    if (!fixedRatios.has(ratio)) throw new Error("unsupported aspect_ratio");
    body.aspect_ratio = ratio;
  } else if (isVisualFusion) {
    const ratio = text(request.aspect_ratio === undefined ? "auto" : request.aspect_ratio);
    if (ratio !== "auto" && !fixedRatios.has(ratio)) throw new Error("unsupported aspect_ratio");
    body.aspect_ratio = ratio;
  }
  return body;
}

function normalizeHappyWan(model, request) {
  const spec = MODELS.get(model);
  const prime = spec.happywan === "prime";
  const fields = new Set([
    "model", "prompt", "resolution", "aspect_ratio", "size", "output_format", "duration",
    "omni_reference_task_type", "generation_type", "image_urls", "image_with_roles",
    "video_urls", "audio_urls", "audio_url", "audio", "return_last_frame", "nsfw_check",
    "watermark", "seed",
  ]);
  if (prime) fields.add("dynamic_range");
  for (const field of Object.keys(request)) {
    if (!fields.has(field)) {
      if (field === "dynamic_range" && !prime) throw new Error("dynamic_range is only available on happywan-prime");
      throw new Error("unsupported field for " + model + ": " + field);
    }
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);

  if (request.prompt !== undefined && typeof request.prompt !== "string") throw new Error("prompt must be a string");
  const prompt = text(request.prompt);
  if (prompt.length > 20000) throw new Error("prompt is too long");

  const rawRes = text(request.resolution === undefined ? spec.defaultResolution : request.resolution).toLowerCase();
  if (!prime && rawRes === "4k") throw new Error("4K is only available on happywan-prime");
  const resolution = normalizedResolution(rawRes, spec);

  const body = { model: model, resolution: resolution };
  if (prime && request.dynamic_range !== undefined) {
    const dr = text(request.dynamic_range).toLowerCase();
    if (dr !== "sdr" && dr !== "hdr") throw new Error("unsupported dynamic_range");
    if (dr === "hdr" && resolution !== "4k") throw new Error("dynamic_range hdr is only available with resolution 4K");
    body.dynamic_range = dr;
  }
  if (request.output_format !== undefined) {
    if (request.output_format !== "mp4") throw new Error("output_format must be mp4");
    body.output_format = "mp4";
  }
  if (request.seed !== undefined && request.seed !== -1) throw new Error("seed must be -1 or omitted");
  if (request.seed === -1) body.seed = -1;

  const taskType = request.omni_reference_task_type === undefined ? "auto" : text(request.omni_reference_task_type);
  if (!["auto", "reference", "edit", "extend"].includes(taskType)) throw new Error("unsupported omni_reference_task_type");
  const generationType = request.generation_type === undefined ? "" : text(request.generation_type).toLowerCase();
  if (generationType && !["frame", "reference"].includes(generationType)) throw new Error("generation_type must be frame or reference");

  const images = request.image_urls === undefined ? [] : (function () {
    if (!Array.isArray(request.image_urls) || !request.image_urls.length || request.image_urls.length > 50) throw new Error("image_urls must contain 1 to 50 URLs");
    return request.image_urls.map(function (url) { return mediaURL(url, "image_urls", true); });
  })();
  const roles = request.image_with_roles === undefined ? [] : (function () {
    if (!Array.isArray(request.image_with_roles) || !request.image_with_roles.length || request.image_with_roles.length > 50) throw new Error("image_with_roles must contain 1 to 50 entries");
    return request.image_with_roles.map(function (entry) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      const role = text(entry.role).toLowerCase();
      if (!["first_frame", "last_frame", "reference_image"].includes(role)) throw new Error("unsupported image role");
      return { url: mediaURL(entry.url, "image_with_roles.url", true), role: role };
    });
  })();
  const videos = request.video_urls === undefined ? [] : urlArray(request.video_urls, "video_urls", 10);
  const audios = [];
  if (request.audio_url !== undefined) audios.push(mediaURL(request.audio_url, "audio_url", false));
  if (request.audio_urls !== undefined) audios.push.apply(audios, urlArray(request.audio_urls, "audio_urls", 10));
  if (audios.length > 10) throw new Error("audio_urls must contain at most 10 URLs");

  if (!prompt && !images.length && !roles.length && !videos.length && !audios.length) throw new Error("prompt or media is required");
  if (prompt) body.prompt = prompt;

  const activeRoles = roles.length > 0;
  const frameRoles = roles.filter(function (entry) { return entry.role === "first_frame" || entry.role === "last_frame"; });
  const refRoles = roles.filter(function (entry) { return entry.role === "reference_image"; });
  if (frameRoles.filter(function (entry) { return entry.role === "first_frame"; }).length > 1 || frameRoles.filter(function (entry) { return entry.role === "last_frame"; }).length > 1) {
    throw new Error("HappyWan accepts at most one first frame and one last frame");
  }

  let hasFrames = false;
  let hasReferences = videos.length > 0 || audios.length > 0;
  if (activeRoles) {
    if (frameRoles.length > 0 && (refRoles.length > 0 || videos.length > 0 || audios.length > 0)) {
      throw new Error("frames and reference media cannot be mixed");
    }
    hasFrames = frameRoles.length > 0;
    if (refRoles.length > 0) hasReferences = true;
  } else if (images.length > 0) {
    if (generationType === "frame") {
      if (videos.length > 0 || audios.length > 0) throw new Error("frames and reference media cannot be mixed");
      if (images.length > 2) throw new Error("frame mode accepts at most 2 images");
      hasFrames = true;
    } else if (generationType === "reference" || videos.length > 0 || audios.length > 0) {
      hasReferences = true;
    } else {
      hasFrames = true;
    }
  }

  if (taskType === "reference" && !hasReferences) throw new Error("needs reference inputs");
  if ((taskType === "edit" || taskType === "extend") && !videos.length) throw new Error(taskType + " requires video_urls");
  if (taskType === "extend" && audios.length > 0) throw new Error("extend does not support reference audio");
  if ((hasFrames || (!hasReferences && !videos.length)) && taskType !== "auto") throw new Error("text and frame generation require omni_reference_task_type auto");

  if (request.aspect_ratio !== undefined && request.size !== undefined && text(request.aspect_ratio) !== text(request.size)) {
    throw new Error("aspect_ratio and size conflict");
  }
  const ratio = text(request.aspect_ratio === undefined ? (request.size === undefined ? "adaptive" : request.size) : request.aspect_ratio);
  const standardRatios = new Set(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"]);
  const is4kPreset = ratio === "UHD" || ratio === "DCI";
  if (!standardRatios.has(ratio) && !is4kPreset) throw new Error("unsupported aspect_ratio");
  if (is4kPreset) {
    if (resolution !== "4k") throw new Error("UHD or DCI requires resolution 4K");
    if (hasFrames) throw new Error("UHD or DCI cannot be used with first or last frame");
  }
  if ((taskType === "edit" || taskType === "extend") && ratio !== "adaptive") throw new Error("edit and extend only accept adaptive aspect_ratio");
  body.aspect_ratio = ratio;

  const duration = request.duration === undefined ? (taskType === "edit" ? -1 : 5) : request.duration;
  if (taskType === "edit") {
    if (duration !== -1) throw new Error("edit requires duration -1 or omitted");
  } else if (duration !== -1) {
    integer(duration, "duration", 2, 45);
  }
  body.duration = duration;

  if (request.omni_reference_task_type !== undefined) body.omni_reference_task_type = taskType;
  if (generationType) body.generation_type = generationType;
  if (images.length) body.image_urls = images;
  if (roles.length) body.image_with_roles = roles;
  if (videos.length) body.video_urls = videos;
  if (audios.length) body.audio_urls = audios;
  for (const field of ["audio", "return_last_frame", "nsfw_check", "watermark"]) {
    if (request[field] !== undefined) body[field] = boolean(request[field], field);
  }
  return body;
}

function normalize(model, request) {
  object(request, "video generation request must be an object");
  const spec = MODELS.get(model);
  if (!spec) throw new Error("unsupported AM video model");
  if (spec.klingV4) return normalizeKlingV4(model, request, !!spec.klingV4Flash);
  if (spec.klingV45Preview) return normalizeKlingV45Preview(model, request);
  if (spec.pixverseV7) return normalizePixverseV7(model, request);
  if (spec.happywan) return normalizeHappyWan(model, request);
  if (spec.magi2) return normalizeMagi2(model, request);
  if (spec.muse) return normalizeMuse(model, request);
  if (spec.viduQ4) return normalizeViduQ4(model, request);
  if (spec.wan3) return normalizeWan3(model, request);
  if (spec.h3Context) return normalizeH3Context(request);
  if (spec.h3Regeneration) return normalizeH3Regeneration(request);
  if (spec.h3) return normalizeH3(model, request);
  if (spec.geminiOmni12) return normalizeGeminiOmni12(model, request);
  if (spec.geminiOmni) return normalizeGeminiOmni(model, request);
  if (model.startsWith("seedance-")) return normalizeSeedance(model, request);
  for (const field of Object.keys(request)) {
    if (!VIDEO_FIELDS.has(field) || !spec.fields.has(field)) throw new Error("unsupported field for " + model + ": " + field);
  }
  if (request.model !== undefined && request.model !== model) throw new Error("model must be " + model);

  const body = { model: model };
  const prompt = text(request.prompt);
  const hasMedia = request.first_frame_image !== undefined || request.image_urls !== undefined || request.image_with_roles !== undefined || request.video_urls !== undefined;
  const optionalMediaPrompt = hasMedia && (["viduq3-am", "viduq3-pro-am", "viduq3-turbo-am", "wan2.7-am"].includes(model)
    || (["kling-3.0-turbo-am", "happyhorse-1.0-am"].includes(model) && request.first_frame_image !== undefined));
  if (!prompt && !optionalMediaPrompt) throw new Error("prompt is required");
  if (prompt.length > (model === "minimax-hailuo-2.3-am" || model === "minimax-hailuo-2.3-fast-am" ? 2000 : model === "kling-3.0-turbo-am" ? 3072 : 5000)) throw new Error("prompt is too long");
  if (prompt) body.prompt = prompt;

  const duration = request.duration === undefined ? (spec.defaultDuration || spec.seconds[2]) : request.duration;
  if (spec.durations) {
    if (!spec.durations.includes(duration)) throw new Error("unsupported duration");
  } else {
    integer(duration, "duration", spec.seconds[0], spec.seconds[1]);
  }
  const resolution = normalizedResolution(request.resolution, spec);
  if ((model === "minimax-hailuo-2.3-am" || model === "minimax-hailuo-2.3-fast-am") && resolution === "1080p" && duration !== 6) throw new Error("1080p Hailuo video must be 6 seconds");
  body.duration = duration;
  body.resolution = resolution;

  const ratioField = spec.fields.has("aspect_ratio") ? "aspect_ratio" : spec.fields.has("size") ? "size" : "";
  const mediaDeterminesRatio = (request.first_frame_image !== undefined && ["kling-3.0-turbo-am", "happyhorse-1.0-am", "skyreels-v4-fast-am"].includes(model))
    || (request.image_urls !== undefined && ["grok-imagine-1.5-video-am", "viduq3-am", "viduq3-pro-am", "viduq3-turbo-am", "wan2.7-am", "skyreels-v4-fast-am"].includes(model))
    || (request.image_with_roles !== undefined && model === "wan2.7-am")
    || (request.video_urls !== undefined && model === "wan2.7-am");
  if (ratioField && !mediaDeterminesRatio) {
    const ratio = text(request[ratioField] || "16:9");
    if (!spec.ratios.has(ratio)) throw new Error("unsupported aspect ratio");
    body[ratioField] = ratio;
  }
  if (request.first_frame_image !== undefined) body.first_frame_image = mediaURL(request.first_frame_image, "first_frame_image", true);
  if (spec.requireFirstFrame && body.first_frame_image === undefined) throw new Error("first_frame_image is required");
  if (request.image_urls !== undefined) body.image_urls = urlArray(request.image_urls, "image_urls", spec.images);
  if (body.first_frame_image !== undefined && body.image_urls !== undefined) throw new Error("first_frame_image and image_urls are mutually exclusive");

  if (request.image_with_roles !== undefined) {
    if (!Array.isArray(request.image_with_roles) || request.image_with_roles.length < 1 || request.image_with_roles.length > 2) throw new Error("image_with_roles must contain 1 or 2 entries");
    body.image_with_roles = request.image_with_roles.map(function (entry) {
      object(entry, "image_with_roles entries must be objects");
      if (!Object.keys(entry).every(function (key) { return key === "url" || key === "role"; })) throw new Error("unsupported image_with_roles field");
      const role = entry.role === undefined ? "first_frame" : entry.role;
      if (!["first_frame", "last_frame"].includes(role)) throw new Error("image role must be first_frame or last_frame");
      return { url: mediaURL(entry.url, "image_with_roles.url", false), role: role };
    });
  }
  if (body.image_urls !== undefined && body.image_with_roles !== undefined) throw new Error("image_urls and image_with_roles are mutually exclusive");
  if (request.video_urls !== undefined) body.video_urls = urlArray(request.video_urls, "video_urls", spec.videos);
  if (body.video_urls !== undefined && (body.image_urls !== undefined || body.image_with_roles && body.image_with_roles.some(function (entry) { return entry.role === "first_frame"; }))) throw new Error("video_urls conflicts with first-frame input");
  if (request.audio_url !== undefined) {
    body.audio_url = mediaURL(request.audio_url, "audio_url", false);
    if (body.video_urls !== undefined) throw new Error("audio_url and video_urls are mutually exclusive");
  }

  for (const field of ["nsfw_check", "watermark", "prompt_optimizer", "prompt_extend", "audio", "generate_audio"]) {
    if (request[field] !== undefined) body[field] = boolean(request[field], field);
  }
  if (request.negative_prompt !== undefined) {
    if (typeof request.negative_prompt !== "string" || request.negative_prompt.length > 2048) throw new Error("negative_prompt is too long");
    body.negative_prompt = request.negative_prompt;
  }
  if (request.seed !== undefined) body.seed = integer(request.seed, "seed", model.startsWith("viduq3-") ? -1 : 0, 4294967295);
  if (request.generation_type !== undefined) {
    if (!spec.generationTypes || !spec.generationTypes.has(request.generation_type)) throw new Error("unsupported generation_type");
    body.generation_type = request.generation_type;
  }
  if (model === "pixverse-v6-am" && body.image_urls && body.image_urls.length === 2 && ![5, 8].includes(duration)) throw new Error("Pixverse first/last-frame mode requires 5 or 8 seconds");
  if (model.startsWith("veo3.1-") && body.generation_type === "frame" && (!body.image_urls || body.image_urls.length < 1 || body.image_urls.length > 2)) throw new Error("Veo frame mode requires 1 to 2 images");
  if (model === "veo3.1-fast-am" && body.generation_type === "reference" && (!body.image_urls || body.image_urls.length < 1 || body.image_urls.length > 3)) throw new Error("Veo reference mode requires 1 to 3 images");
  return body;
}

function taskData(task) {
  const snapshot = task && task.data;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return {};
  const response = snapshot.response && typeof snapshot.response === "object" && !Array.isArray(snapshot.response) ? snapshot.response : snapshot;
  return response.data && typeof response.data === "object" && !Array.isArray(response.data) ? response.data : {};
}

function progress(value) {
  const parsed = Number(String(value === undefined || value === null ? "" : value).replace("%", ""));
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : undefined;
}

function failure(data, fallback) {
  if (data.error && typeof data.error === "object" && text(data.error.message)) return publicMessage(data.error.message);
  return publicMessage(data.error) || publicMessage(data.message) || publicMessage(fallback);
}

function videoURLs(task) {
  const data = taskData(task);
  const result = data.result && typeof data.result === "object" ? data.result : {};
  const urls = [];
  function add(value) {
    if (typeof value === "string" && /^https?:\/\//i.test(value) && !urls.includes(value)) urls.push(value);
    if (Array.isArray(value)) for (const item of value) add(item && typeof item === "object" ? item.url : item);
  }
  add(data.video_url);
  add(data.output && data.output.video_url);
  add(result.video_url);
  add(result.video_urls);
  add(result.videos);
  return urls;
}

function videoArtifacts(task) {
  const items = videoURLs(task).map(function (url) { return { url: url, type: "video", mimeType: /\.mov(?:[?#]|$)/i.test(url) ? "video/quicktime" : /\.mp4(?:[?#]|$)/i.test(url) ? "video/mp4" : undefined }; });
  const data = taskData(task);
  if (data.result && typeof data.result.last_frame_url === "string" && /^https?:\/\//i.test(data.result.last_frame_url)) {
    const url = data.result.last_frame_url;
    items.push({ url: url, type: "image", mimeType: /\.png(?:[?#]|$)/i.test(url) ? "image/png" : /\.jpe?g(?:[?#]|$)/i.test(url) ? "image/jpeg" : undefined });
  }
  for (const video of data.result && data.result.videos || []) {
    if (video && typeof video.last_frame_url === "string" && /^https?:\/\//i.test(video.last_frame_url)) items.push({ url: video.last_frame_url, type: "image", mimeType: /\.png(?:[?#]|$)/i.test(video.last_frame_url) ? "image/png" : /\.jpe?g(?:[?#]|$)/i.test(video.last_frame_url) ? "image/jpeg" : undefined });
  }
  return items;
}

function artifactKey(index, url) {
  return "video-" + index + "-" + utils.hmacSHA256(url, "new-api:apimart-video:artifact-key");
}

export function buildSubmitRequest(ctx) {
  const request = object(ctx.requestBody, "video generation request is required");
  const publicModel = text(ctx.model || request.model);
  const spec = MODELS.get(publicModel) || (ctx.upstreamModel === "muse-video-ext" ? MODELS.get(MUSE_MODEL) : ctx.upstreamModel === "muse-video-2-ext" ? MODELS.get(MUSE2_MODEL) : ctx.upstreamModel === "kling-v4" ? MODELS.get(KLING_V4_MODEL) : ctx.upstreamModel === "kling-v4-flash" ? MODELS.get(KLING_V4_FLASH_MODEL) : ctx.upstreamModel === "kling-v4.5-preview" ? MODELS.get(KLING_V45_PREVIEW_MODEL) : ctx.upstreamModel === "pixverse-v7" ? MODELS.get(PIXVERSE_V7_MODEL) : ctx.upstreamModel === "happywan" ? MODELS.get(HAPPYWAN_MODEL) : ctx.upstreamModel === "happywan-prime" ? MODELS.get(HAPPYWAN_PRIME_MODEL) : ctx.upstreamModel === "magi-2" ? MODELS.get(MAGI2_MODEL) : undefined);
  if (!spec) throw new Error("unsupported AM video model");
  const upstream = text(ctx.upstreamModel);
  const museUpstreamMatch = spec.muse && (upstream === "muse-video-ext" || upstream === "muse-video-2-ext");
  if (upstream && upstream !== publicModel && upstream !== spec.upstream && !museUpstreamMatch) throw new Error("upstream model does not match the public video model");
  const body = ctx.action === "asset" ? normalizeAssets(request) : spec.muse ? normalizeMuse(publicModel, request) : spec.klingV4 ? normalizeKlingV4(publicModel, request, !!spec.klingV4Flash) : normalize(publicModel, request);
  if (publicModel === H3_REGENERATION_MODEL) {
    const origin = (ctx.originTasks || []).find(function (task) { return task.taskId === body.source_task_id; });
    const facts = origin && origin.state && origin.state.h3Source;
    if (!origin || origin.model !== "minimax-h3-am" || origin.action !== "video_generation" || origin.status !== "SUCCESS" || !facts || facts.resolution !== "768p" || !text(origin.upstreamTaskId)) {
      throw new Error("source_task_id must reference your successful MiniMax-H3 768P task");
    }
    body.source_task_id = origin.upstreamTaskId;
  }
  body.model = upstream && upstream !== publicModel ? upstream : spec.upstream;
  if ((publicModel === "gemini-omni-1.1-flash-am" || spec.geminiOmni12) && body.extend_from_task_id) {
    const origin = (ctx.originTasks || []).find(function (task) { return task.taskId === body.extend_from_task_id; });
    if (!origin || origin.model !== publicModel || origin.action !== "video_generation" || origin.status !== "SUCCESS" || !text(origin.upstreamTaskId)) throw new Error("extend_from_task_id must reference your successful Gemini Omni task");
    body.extend_from_task_id = origin.upstreamTaskId;
  }
  if (spec.muse && body.extend_from_task_id) {
    const origin = (ctx.originTasks || []).find(function (task) { return task.taskId === body.extend_from_task_id; });
    if (!origin || !isMuseModel(origin.model, "") || origin.action !== "video_generation" || origin.status !== "SUCCESS" || !text(origin.upstreamTaskId)) throw new Error("extend_from_task_id must reference your successful Muse task");
    body.extend_from_task_id = origin.upstreamTaskId;
  }
  if (body.draft_task_id) body.draft_task_id = seedanceDraftOrigin(ctx, body).upstreamTaskId;
  if (publicModel.startsWith("seedance-") && ctx.action !== "asset") {
    for (const field of ["image_urls", "video_urls", "audio_urls", "image_with_roles"]) {
      if (!body[field]) continue;
      body[field] = body[field].map(function (entry) {
        const url = typeof entry === "string" ? entry : entry.url;
        if (!url.startsWith("am-asset://")) return entry;
        const parts = url.slice(11).split("/");
        const origin = (ctx.originTasks || []).find(function (task) { return task.taskId === parts[0] && task.action === "asset"; });
        if (!origin) throw new Error("asset reference is not an owned Seedance asset task");
        const data = taskData(origin);
        const assets = data.result && data.result.usable_assets;
        const asset = Array.isArray(assets) && assets[Number(parts[1])];
        if (!asset || asset.status !== "Active" || !/^asset:\/\/[A-Za-z0-9_-]+$/.test(asset.asset_url)) throw new Error("asset is not available");
        return typeof entry === "string" ? asset.asset_url : { url: asset.asset_url, role: entry.role };
      });
    }
  }
  const headers = { Accept: "application/json", "Content-Type": "application/json", Authorization: "Bearer " + ctx.apiKey };
  if (spec.muse) {
    const supplied = Object.entries(ctx.requestHeaders || {}).find(function (entry) { return entry[0].toLowerCase() === "idempotency-key"; });
    const key = supplied ? supplied[1] : "am-muse-" + ctx.publicTaskId;
    if (typeof key !== "string" || !/^[\x21-\x7e]{1,191}$/.test(key) || !supplied && !text(ctx.publicTaskId)) throw new Error("Idempotency-Key must contain 1 to 191 visible ASCII characters");
    headers["Idempotency-Key"] = key;
  }
  return {
    url: ctx.baseUrl + (ctx.action === "asset" ? "/v1/seedance2/private-avatar/assets" : "/v1/videos/generations"),
    method: "POST",
    headers: headers,
    body: body,
    action: ctx.action === "asset" ? "asset" : "video_generation",
  };
}

export function parseSubmitResponse(ctx, response) {
  const body = object(response && response.body, "invalid AM submit response");
  if (ctx.model === KLING_V4_MODEL || ctx.upstreamModel === "kling-v4" || ctx.model === KLING_V4_FLASH_MODEL || ctx.upstreamModel === "kling-v4-flash" || ctx.model === KLING_V45_PREVIEW_MODEL || ctx.upstreamModel === "kling-v4.5-preview") {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id || entry.id) : "";
    if ([200, 202].includes(Number(body.code)) && taskId) return { taskId: taskId, taskData: body };
    return { taskId: "kling-v4-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM Kling V4 submission has no task ID; investigate before resubmitting") } };
  }
  if (ctx.model === PIXVERSE_V7_MODEL || ctx.upstreamModel === "pixverse-v7") {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id || entry.id) : "";
    if ([200, 202].includes(Number(body.code)) && taskId) return { taskId: taskId, taskData: body };
    return { taskId: "pixverse-v7-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM PixVerse V7 submission has no task ID; investigate before resubmitting") } };
  }
  if (ctx.model === HAPPYWAN_MODEL || ctx.upstreamModel === "happywan" || ctx.model === HAPPYWAN_PRIME_MODEL || ctx.upstreamModel === "happywan-prime") {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id || entry.id) : "";
    if ([200, 202].includes(Number(body.code)) && taskId) return { taskId: taskId, taskData: body };
    return { taskId: "happywan-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM HappyWan submission has no task ID; investigate before resubmitting") } };
  }
  if (ctx.model === MAGI2_MODEL || ctx.upstreamModel === "magi-2") {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id || entry.id) : "";
    if ([200, 202].includes(Number(body.code)) && taskId) return { taskId: taskId, taskData: body };
    return { taskId: "magi-2-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM MAGI-2 submission has no task ID; investigate before resubmitting") } };
  }
  if (isMuseModel(ctx.model, ctx.upstreamModel)) {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id || entry.id) : "";
    if ([200, 202].includes(Number(body.code)) && taskId) return { taskId: taskId, taskData: body };
    // A 2xx business rejection or indeterminate reply must not become a 502
    // that the host retries, potentially starting another paid generation.
    return { taskId: "muse-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM Muse submission has no task ID; retain the operation key and investigate before resubmitting") } };
  }
  if (ctx.model === OMNI12_MODEL || ctx.model === OMNI12_EXT_MODEL) {
    const entry = Array.isArray(body.data) ? body.data[0] : body.data;
    const taskId = entry && typeof entry === "object" ? text(entry.task_id) : "";
    if (Number(body.code) === 200 && taskId) return { taskId: taskId, taskData: body };
    return { taskId: "omni12-submit-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failure(body, "AM Omni submission has no task ID; investigate before resubmitting") } };
  }
  if (Number(body.code) !== 200) throw new Error(publicMessage(body.message) || failure(body, "AM video task submission failed"));
  const entry = ctx.action === "asset" ? body.data || {} : Array.isArray(body.data) && body.data[0] && typeof body.data[0] === "object" ? body.data[0] : {};
  const taskId = text(ctx.action === "asset" ? entry.id : entry.task_id);
  if (!taskId) throw new Error("AM submit response is missing task_id");
  const result = { taskId: taskId, taskData: body };
  if (ctx.model === "minimax-h3-am" && ctx.action === "video_generation") {
    const request = normalize(ctx.model, ctx.requestBody || {});
    result.state = { h3Source: { version: 1, resolution: request.resolution, duration: request.duration } };
  }
  if (ctx.model === "seedance-2.5-am" && ctx.action !== "asset" && ctx.requestBody && ctx.requestBody.draft === true) {
    const request = normalizeSeedance(ctx.model, ctx.requestBody);
    result.state = { seedanceDraft: { version: 1, draft: true, duration: request.duration, upstreamModel: ctx.upstreamModel && ctx.upstreamModel !== ctx.model ? ctx.upstreamModel : "seedance-2.5" } };
  }
  return result;
}

function amTaskCredits(data) {
  const cost = data && data.cost;
  const credits = data && data.credits_cost;
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 100) throw new Error("AM completed task has invalid cost");
  if (credits !== undefined && (typeof credits !== "number" || !Number.isFinite(credits) || Math.abs(credits - cost * 10) > 0.00001)) throw new Error("AM cost and credits_cost disagree");
  return Math.round((credits === undefined ? cost * 10 : credits) * 1e8) / 1e8;
}

export function extractUsage(ctx) {
  if (ctx.usagePurpose === "billing_ratios") return null;
  const request = ctx.requestBody || {};
  const model = text(ctx.model || request.model);
  if (model === KLING_V4_MODEL || ctx.upstreamModel === "kling-v4" || model === KLING_V4_FLASH_MODEL || ctx.upstreamModel === "kling-v4-flash") {
    const flash = ctx.upstreamModel === "kling-v4-flash" || model === KLING_V4_FLASH_MODEL;
    const body = normalizeKlingV4(model, request, flash);
    const taskType = body.omni_reference_task_type;
    const hasVideoInput = taskType === "edit" || taskType !== "extend" && !!body.video_urls;
    // User-confirmed AM policy: reserve the 30-second input ceiling instead
    // of trusting client media metadata. Omitted edit duration stays omitted
    // upstream, but reserves a 30-second output. Extend bills only new seconds.
    // Flash uses the same user-approved ceiling policy, with its own documented
    // 20-second limit and prices. Never trust client-supplied media durations.
    const inputCeiling = flash ? 20 : 30;
    const outputSeconds = body.duration === undefined ? inputCeiling : body.duration;
    const billableSeconds = hasVideoInput ? outputSeconds + Math.max(outputSeconds, inputCeiling) : outputSeconds;
    const rates = flash ? KLING_V4_FLASH_CREDITS_PER_SECOND : KLING_V4_CREDITS_PER_SECOND[body.resolution];
    const rate = rates[hasVideoInput ? 1 : 0];
    return { upstream_credits: Math.round(billableSeconds * rate * 1e8) / 1e8 };
  }
  if (model === KLING_V45_PREVIEW_MODEL || ctx.upstreamModel === "kling-v4.5-preview") {
    const body = normalizeKlingV45Preview(model, request);
    return { upstream_credits: Math.round(body.duration * KLING_V45_PREVIEW_CREDITS_PER_SECOND[body.resolution] * 1e8) / 1e8 };
  }
  if (model === PIXVERSE_V7_MODEL || ctx.upstreamModel === "pixverse-v7") {
    const body = normalizePixverseV7(model, request);
    return { upstream_credits: Math.round(body.duration * PIXVERSE_V7_CREDITS_PER_SECOND[body.resolution] * 1e8) / 1e8 };
  }
  if (model === HAPPYWAN_MODEL || ctx.upstreamModel === "happywan" || model === HAPPYWAN_PRIME_MODEL || ctx.upstreamModel === "happywan-prime") {
    const targetModel = MODELS.has(model) ? model : (ctx.upstreamModel === "happywan-prime" ? HAPPYWAN_PRIME_MODEL : HAPPYWAN_MODEL);
    const body = normalizeHappyWan(targetModel, request);
    const outputSeconds = body.duration === -1 ? 45 : body.duration;
    // Remote video URLs do not expose trustworthy duration; reserve the
    // documented 45-second input ceiling and settle from authenticated data.cost.
    const inputSeconds = body.video_urls ? 45 : 0;
    return { upstream_credits: Math.round((outputSeconds + inputSeconds) * HAPPYWAN_CREDITS_PER_SECOND[body.resolution] * 1e8) / 1e8 };
  }
  if (model === MAGI2_MODEL || ctx.upstreamModel === "magi-2") {
    const body = normalizeMagi2(model, request);
    return { upstream_credits: Math.round(body.duration * MAGI2_CREDITS_PER_SECOND * 1e8) / 1e8 };
  }
  if (isMuseModel(model, ctx.upstreamModel)) {
    const body = normalizeMuse(model, request);
    return { upstream_credits: Math.round(body.duration * MUSE_CREDITS_PER_SECOND * 1e8) / 1e8 };
  }
  // APIMart preauthorizes Context-IR at ¥0.8. Completion still replaces this
  // estimate with the validated upstream cost/credits_cost fact below.
  if (model === H3_CONTEXT_MODEL) return { upstream_credits: 0.8 };
  if (model === H3_REGENERATION_MODEL) return { upstream_credits: 10 };
  if (model === "minimax-h3-am") return { upstream_credits: 30 };
  if (model === "minimax-h3-max-am") return { upstream_credits: h3MaxReservationCredits(request) };
  if (model === OMNI12_MODEL || model === OMNI12_EXT_MODEL) {
    const body = normalizeGeminiOmni12(model, request);
    const hasVideo = !!(body.video_urls || body.extend_from_task_id);
    const rates = model === OMNI12_EXT_MODEL ? OMNI12_EXT_CREDITS_PER_SECOND : OMNI12_ESTIMATE_CREDITS_PER_SECOND;
    const rate = rates[body.resolution];
    // Preserve max(10,duration), or the 15s input ceiling with uploaded video
    // or a source task, for both models. Successful completion replaces this
    // reservation with actual data.cost regardless of the resolution rate.
    const seconds = hasVideo ? 15 : Math.max(10, body.duration);
    return { upstream_credits: Math.round(rate * seconds * 1e8) / 1e8 };
  }
  if (model === "gemini-omni-1.1-flash-ext-am") return { upstream_credits: geminiOmniExtReservationCredits(request) };
  if (model === "gemini-omni-1.1-flash-am") return { upstream_credits: geminiOmniReservationCredits(request) };
  if (model.startsWith("wan3.0-video")) {
    const body = normalizeWan3(model, request);
    const seconds = body.duration === -1 ? 30 : body.duration;
    return { upstream_credits: Math.round(WAN3_CREDITS_PER_SECOND[model][body.resolution] * seconds * 1e8) / 1e8 };
  }
  if (model.startsWith("seedance-")) {
    const asset = ctx.action === "asset";
    const body = asset ? normalizeAssets(request) : normalize(model, request);
    if (asset) return { upstream_credits: 0 };
    if (body.draft_task_id) {
      const origin = seedanceDraftOrigin(ctx, body);
      const duration = origin.state.seedanceDraft.duration;
      const seconds = duration === -1 ? 30 : duration;
      return { upstream_credits: Math.round(seconds * SEEDANCE_CREDITS_PER_SECOND[model]["1080p"][0] * 1e8) / 1e8 };
    }
    const hasVideo = !asset && !!body.video_urls;
    // Remote media durations are not client-trusted billing facts. Reserve the
    // documented total-input ceiling; final cost replaces this estimate.
    const seconds = body.duration === -1 ? 30 : body.duration;
    const inputSeconds = hasVideo ? (model === "seedance-2.5-am" || model === "seedance-2.6-am" || model === "seedance-2.6-flash-am" ? 30 : 15.2) : 0;
    const rates = SEEDANCE_CREDITS_PER_SECOND[model][body.resolution || "720p"];
    const rate = rates[hasVideo ? 1 : 0];
    return { upstream_credits: Math.round((seconds + inputSeconds) * rate * 1e8) / 1e8 };
  }
  const body = normalize(model, request);
  const usage = { resolution: body.resolution };
  if (model.startsWith("veo3.1-")) usage.requests = 1;
  else usage.seconds = body.duration;
  if (model === "pixverse-v6-am") usage.audio = body.audio === true ? "on" : "off";
  return usage;
}

function wan3Cost(data) {
  const credits = data && data.credits_cost;
  const cost = data && data.cost;
  if (credits !== undefined) {
    if (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0 || credits > 100) throw new Error("AM completed Wan3 task has invalid credits_cost");
    if (cost !== undefined && (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 10 || Math.abs(credits - cost * 10) > 0.00001)) throw new Error("AM Wan3 cost and credits_cost disagree");
    return Math.round(credits * 1e8) / 1e8;
  }
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 10) throw new Error("AM completed Wan3 task has invalid cost");
  return Math.round(cost * 10 * 1e8) / 1e8;
}

function seedanceCost(data) {
  // Only the authenticated upstream response is accepted. $100 is a safety
  // ceiling above the documented single-task maximum, not a pricing rate.
  const cost = data.cost;
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 100) throw new Error("AM completed task has invalid cost");
  if (data.credits_cost !== undefined && (typeof data.credits_cost !== "number" || !Number.isFinite(data.credits_cost) || Math.abs(data.credits_cost - cost * 10) > 0.00001)) throw new Error("AM cost and credits_cost disagree");
  return Math.round(cost * 1e9) / 1e8;
}

export function extractUsageOnComplete(ctx, result, body) {
  if (result.status !== "SUCCESS") return null;
  const model = String(ctx.model || "");
  const data = object(body.data, "missing AM task data");
  if (model === KLING_V4_MODEL || ctx.upstreamModel === "kling-v4" || model === KLING_V4_FLASH_MODEL || ctx.upstreamModel === "kling-v4-flash" || model === KLING_V45_PREVIEW_MODEL || ctx.upstreamModel === "kling-v4.5-preview" || model === PIXVERSE_V7_MODEL || ctx.upstreamModel === "pixverse-v7" || model === HAPPYWAN_MODEL || ctx.upstreamModel === "happywan" || model === HAPPYWAN_PRIME_MODEL || ctx.upstreamModel === "happywan-prime" || model === MAGI2_MODEL || ctx.upstreamModel === "magi-2") return { upstream_credits: amTaskCredits(data) };
  if (isMuseModel(model, ctx.upstreamModel)) return { upstream_credits: museTaskCredits(data) };
  if (model === H3_CONTEXT_MODEL || model === "minimax-h3-am" || model === "minimax-h3-max-am" || model === H3_REGENERATION_MODEL || model === OMNI12_MODEL || model === OMNI12_EXT_MODEL || model.startsWith("gemini-omni-1.1-flash")) return { upstream_credits: amTaskCredits(data) };
  if (model.startsWith("wan3.0-video")) return { upstream_credits: wan3Cost(data) };
  if (!model.startsWith("seedance-") || ctx.action === "asset") return null;
  return { upstream_credits: seedanceCost(data) };
}

export function buildQueryRequest(ctx) {
  const taskId = text(ctx.taskId);
  if (!taskId) throw new Error("task_id is required");
  // The active AM channel returns 404 on the model-specific documentation URL;
  // its authenticated existing-task response explicitly requires /v1/tasks.
  return { url: ctx.baseUrl + "/v1/tasks/" + encodeURIComponent(taskId), method: "GET", headers: { Accept: "application/json", Authorization: "Bearer " + ctx.apiKey } };
}

export function parseTaskResult(ctx, body) {
  const response = object(body, "invalid AM task response");
  const muse = isMuseModel(ctx.model, ctx.upstreamModel);
  const omni12 = ctx.model === OMNI12_MODEL || ctx.model === OMNI12_EXT_MODEL;
  const klingV4 = ctx.model === KLING_V4_MODEL || ctx.upstreamModel === "kling-v4" || ctx.model === KLING_V4_FLASH_MODEL || ctx.upstreamModel === "kling-v4-flash" || ctx.model === KLING_V45_PREVIEW_MODEL || ctx.upstreamModel === "kling-v4.5-preview";
  const pixverseV7 = ctx.model === PIXVERSE_V7_MODEL || ctx.upstreamModel === "pixverse-v7";
  const happywan = ctx.model === HAPPYWAN_MODEL || ctx.upstreamModel === "happywan" || ctx.model === HAPPYWAN_PRIME_MODEL || ctx.upstreamModel === "happywan-prime";
  const magi2 = ctx.model === MAGI2_MODEL || ctx.upstreamModel === "magi-2";
  if (omni12 && Number(response.code) !== 200) throw new Error("AM Omni task query temporarily unavailable");
  if (klingV4 && Number(response.code) !== 200) throw new Error("AM Kling V4 task query temporarily unavailable");
  if (pixverseV7 && Number(response.code) !== 200) throw new Error("AM PixVerse V7 task query temporarily unavailable");
  if (happywan && Number(response.code) !== 200) throw new Error("AM HappyWan task query temporarily unavailable");
  if (magi2 && Number(response.code) !== 200) throw new Error("AM MAGI-2 task query temporarily unavailable");
  if (muse && Number(response.code) !== 200) throw new Error("AM Muse task query temporarily unavailable");
  if (Number(response.code) !== 200) return { code: Number(response.code) || 0, status: "FAILURE", progress: "100%", reason: failure(response, "AM video task query failed") };
  const data = object(response.data, "AM task response is missing data");
  const statuses = { submitted: "SUBMITTED", queued: "SUBMITTED", pending: "SUBMITTED", in_progress: "IN_PROGRESS", processing: "IN_PROGRESS", running: "IN_PROGRESS", completed: "SUCCESS", succeeded: "SUCCESS", success: "SUCCESS", failed: "FAILURE", failure: "FAILURE", cancelled: "FAILURE", canceled: "FAILURE" };
  const status = statuses[text(data.status).toLowerCase()];
  if (status === "SUCCESS" && String(ctx.model || "").startsWith("seedance-") && ctx.action !== "asset") seedanceCost(data);
  if (!status) return { status: "UNKNOWN", reason: "unrecognized AM task status: " + String(data.status || "") };
  if (omni12 && status === "SUCCESS") {
    amTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed Omni task is missing video output");
  }
  if (muse && status === "SUCCESS") {
    // Delay terminal success until actual-cost settlement and the video exist;
    // completion hook errors alone would otherwise silently retain reservation.
    museTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed Muse task is missing video output");
  }
  if (klingV4 && status === "SUCCESS") {
    // The model page documents data.cost and result.videos[].url[]; do not
    // publish success until actual settlement facts and video output exist.
    amTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed Kling V4 task is missing video output");
  }
  if (pixverseV7 && status === "SUCCESS") {
    amTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed PixVerse V7 task is missing video output");
  }
  if (happywan && status === "SUCCESS") {
    amTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed HappyWan task is missing video output");
  }
  if (magi2 && status === "SUCCESS") {
    amTaskCredits(data);
    if (!videoURLs({ data: response }).length) throw new Error("AM completed MAGI-2 task is missing video output");
  }
  const value = progress(data.progress);
  return { status: status, progress: status === "SUCCESS" || status === "FAILURE" ? "100%" : value === undefined ? "" : value + "%", reason: status === "FAILURE" ? failure(data, "AM video task failed") : "" };
}

export function listArtifacts(task) {
  if (String(task && task.status || "").toUpperCase() !== "SUCCESS") return [];
  return videoArtifacts(task).map(function (item, index) { const artifact = { key: artifactKey(index, item.url), type: item.type }; if (item.mimeType) artifact.mimeType = item.mimeType; return artifact; });
}

export function buildContentRequest(ctx) {
  const urls = videoArtifacts(ctx).map(function (item) { return item.url; });
  for (let index = 0; index < urls.length; index += 1) {
    if (artifactKey(index, urls[index]) === ctx.artifactKey) return { url: urls[index], method: ctx.clientRequest.method, credentialless: true };
  }
  throw new Error("artifact_not_found");
}

function studioVideoArtifacts(ctx, task) {
  const ctxArtifacts = ctx && ctx.artifacts && typeof ctx.artifacts === "object" && !Array.isArray(ctx.artifacts) ? ctx.artifacts : null;
  if (ctxArtifacts && Object.keys(ctxArtifacts).length > 0) {
    const mapped = [];
    for (const item of Object.values(ctxArtifacts)) {
      if (item && text(item.url)) {
        mapped.push({
          key: text(item.key) || "video-" + mapped.length,
          type: text(item.type) || "video",
          url: text(item.url),
          mime_type: text(item.mimeType) || text(item.mime_type) || "video/mp4",
        });
      }
    }
    if (mapped.length > 0) return mapped;
  }
  const data = taskData(task);
  const videos = data && data.result && Array.isArray(data.result.videos) ? data.result.videos : [];
  const artifacts = [];
  for (const vid of videos) {
    const urls = vid && Array.isArray(vid.url) ? vid.url : (vid && typeof vid.url === "string" ? [vid.url] : []);
    for (const url of urls) {
      if (!text(url)) continue;
      artifacts.push({ key: "video-" + artifacts.length, type: "video", url: text(url), mime_type: "video/mp4" });
    }
  }
  return artifacts;
}

export const native = {
  decodeStudioSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const envelope = object(ctx.body.value, "request body must be an object");
    const model = text(envelope.model);
    const params = envelope.params && typeof envelope.params === "object" && !Array.isArray(envelope.params) ? envelope.params : {};
    const inputs = envelope.inputs && typeof envelope.inputs === "object" && !Array.isArray(envelope.inputs) ? envelope.inputs : {};
    const flat = Object.assign({}, params, { model: model });
    if (text(envelope.prompt) && !flat.prompt) flat.prompt = envelope.prompt;
    const rawImages = Array.isArray(inputs.images) ? inputs.images : Array.isArray(inputs.image) ? inputs.image : [];
    if (rawImages.length > 0 && !flat.image_urls) {
      flat.image_urls = rawImages.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    }
    const rawFirstFrame = Array.isArray(inputs.first_frame) ? inputs.first_frame[0] : inputs.first_frame;
    const firstFrameURL = typeof rawFirstFrame === "string" ? text(rawFirstFrame) : text(rawFirstFrame && rawFirstFrame.url);
    if (firstFrameURL && !flat.first_frame_image) flat.first_frame_image = firstFrameURL;
    const rawLastFrame = Array.isArray(inputs.last_frame) ? inputs.last_frame[0] : inputs.last_frame;
    const lastFrameURL = typeof rawLastFrame === "string" ? text(rawLastFrame) : text(rawLastFrame && rawLastFrame.url);
    if (lastFrameURL && !flat.last_frame_image) flat.last_frame_image = lastFrameURL;
    const rawVideos = Array.isArray(inputs.videos) ? inputs.videos : Array.isArray(inputs.video) ? inputs.video : [];
    if (rawVideos.length > 0 && !flat.video_urls) {
      flat.video_urls = rawVideos.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    }
    const rawAudios = Array.isArray(inputs.audios) ? inputs.audios : Array.isArray(inputs.audio) ? inputs.audio : [];
    if (rawAudios.length > 0 && !flat.audio_urls) {
      flat.audio_urls = rawAudios.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    }
    const capability = text(envelope.capability);
    if (model === MAGI2_MODEL && capability === "image_to_video_reference") {
      const hasImages = (Array.isArray(flat.image_urls) && flat.image_urls.length > 0) || (Array.isArray(flat.image_with_roles) && flat.image_with_roles.length > 0);
      const hasVideos = Array.isArray(flat.video_urls) && flat.video_urls.length > 0;
      const hasAudios = Array.isArray(flat.audio_urls) && flat.audio_urls.length > 0;
      if (hasImages && !hasVideos && !hasAudios && (!flat.omni_reference_task_type || flat.omni_reference_task_type === "auto")) {
        flat.omni_reference_task_type = "reference";
      }
    }
    if (model === PIXVERSE_V7_MODEL) {
      const fusionMode = capability === "image_to_video_reference" || capability === "video_to_video" || capability === "audio_to_video" || (Array.isArray(flat.video_urls) && flat.video_urls.length > 0) || (Array.isArray(flat.audio_urls) && flat.audio_urls.length > 0);
      if (fusionMode) {
        if (Array.isArray(flat.image_urls) && flat.image_urls.length > 0 && !flat.image_references) {
          flat.image_references = flat.image_urls.map(function (url) { return { url: url }; });
        }
        delete flat.image_urls;
        if (Array.isArray(flat.video_urls) && flat.video_urls.length > 0 && !flat.video_references) {
          flat.video_references = flat.video_urls.map(function (url) { return { url: url }; });
        }
        delete flat.video_urls;
        if (Array.isArray(flat.audio_urls) && flat.audio_urls.length > 0 && !flat.audio_references) {
          flat.audio_references = flat.audio_urls.map(function (url) { return { url: url }; });
        }
        delete flat.audio_urls;
      }
    }
    if (model === HAPPYWAN_MODEL || model === HAPPYWAN_PRIME_MODEL || model === "seedance-2.6-am" || model === "seedance-2.6-flash-am") {
      if ((flat.first_frame_image || flat.last_frame_image) && !flat.image_with_roles) {
        const frameRoles = [];
        if (flat.first_frame_image) frameRoles.push({ url: flat.first_frame_image, role: "first_frame" });
        if (flat.last_frame_image) frameRoles.push({ url: flat.last_frame_image, role: "last_frame" });
        flat.image_with_roles = frameRoles;
        delete flat.first_frame_image;
        delete flat.last_frame_image;
      }
      if ((model === HAPPYWAN_MODEL || model === HAPPYWAN_PRIME_MODEL) && capability === "image_to_video_reference") {
        const hasImages = Array.isArray(flat.image_urls) && flat.image_urls.length > 0;
        const hasVideos = Array.isArray(flat.video_urls) && flat.video_urls.length > 0;
        const hasAudios = Array.isArray(flat.audio_urls) && flat.audio_urls.length > 0;
        if (hasImages && !hasVideos && !hasAudios) {
          if (!flat.generation_type) flat.generation_type = "reference";
          if (!flat.omni_reference_task_type || flat.omni_reference_task_type === "auto") flat.omni_reference_task_type = "reference";
        }
      }
    }
    const originID = text(envelope.origin_task_id);
    if (model === H3_CONTEXT_MODEL) {
      return native.decodeH3ContextIR({ body: { kind: "json", value: flat } });
    }
    if (model === H3_REGENERATION_MODEL) {
      if (originID && !flat.source_task_id) flat.source_task_id = originID;
      return native.decodeH3Regeneration({ body: { kind: "json", value: flat } });
    }
    if (originID) {
      if (model.startsWith("seedance-") && model !== "seedance-2.6-am" && model !== "seedance-2.6-flash-am" && !flat.draft_task_id) flat.draft_task_id = originID;
      else if ((model === "gemini-omni-1.1-flash-am" || isMuseModel(model, "") || (MODELS.has(model) && MODELS.get(model).geminiOmni12)) && !flat.extend_from_task_id) {
        flat.extend_from_task_id = originID;
      }
    }
    if (flat.draft_mode === true) {
      flat.draft = true;
      delete flat.draft_mode;
    }
    return native.decodeVideoGeneration({ body: { kind: "json", value: flat } });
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
  renderStudioTask: function (ctx, task) {
    const status = String((task && task.status) || "").toUpperCase();
    const data = taskData(task);
    const reason = failure(data, task && task.fail_reason);
    return {
      task_id: (task && task.task_id) || "",
      status: status,
      progress: (task && task.progress) || "",
      artifacts: status === "SUCCESS" ? studioVideoArtifacts(ctx, task) : [],
      error: status === "FAILURE" || reason ? { code: "task_failed", message: publicMessage(reason) || "AM video task failed" } : null,
    };
  },
  decodeSeedanceAssets: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const body = normalizeAssets(ctx.body.value);
    return { kind: "submit", model: body.model, action: "asset", requestBody: body };
  },
  decodeH3ContextIR: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    return { kind: "submit", model: H3_CONTEXT_MODEL, action: "context_ir", requestBody: normalizeH3Context(ctx.body.value) };
  },
  decodeH3Regeneration: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const body = normalizeH3Regeneration(ctx.body.value);
    return { kind: "submit", model: H3_REGENERATION_MODEL, action: "regeneration", requestBody: body, originTaskIds: [body.source_task_id] };
  },
  decodeVideoGeneration: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const request = object(ctx.body.value, "request body must be an object");
    const model = text(request.model);
    const body = normalize(model, request);
    const intent = { kind: "submit", model: model, action: "video_generation", requestBody: body };
    if ((model === "gemini-omni-1.1-flash-am" || isMuseModel(model, "") || MODELS.get(model).geminiOmni12) && body.extend_from_task_id) intent.originTaskIds = [body.extend_from_task_id];
    if (model.startsWith("seedance-")) {
      const refs = body.draft_task_id ? [body.draft_task_id] : assetReferences(body);
      if (refs.length) intent.originTaskIds = refs;
    }
    return intent;
  },
  renderSubmitted: function (_ctx, task) {
    return { code: 200, data: [{ status: "submitted", task_id: task.task_id || "" }] };
  },
  renderTask: function (_ctx, task) {
    const data = taskData(task);
    const statusMap = { SUBMITTED: "submitted", QUEUED: "submitted", IN_PROGRESS: "processing", SUCCESS: "completed", FAILURE: "failed" };
    const response = { id: task.task_id || "", status: statusMap[String(task.status || "").toUpperCase()] || "submitted", progress: progress(task.progress) };
    if (data.created !== undefined) response.created = data.created;
    if (data.completed !== undefined) response.completed = data.completed;
    if (data.result !== undefined) {
      if (task.action === "asset" || Array.isArray(data.result.usable_assets)) {
        const usableAssets = Array.isArray(data.result.usable_assets) ? data.result.usable_assets : [];
        response.result = { usable_assets: usableAssets.map(function (asset, index) {
          return { asset_url: "am-asset://" + task.task_id + "/" + index, status: asset.status };
        }), failed_count: Array.isArray(data.result.failed_assets) ? data.result.failed_assets.length : 0 };
      } else response.result = data.result;
    }
    const reason = failure(data, task.fail_reason);
    if (reason) response.error = { message: reason };
    return { code: 200, data: response };
  },
  error: function (_ctx, error) { return { code: error.code, message: publicMessage(error.message) }; },
};
