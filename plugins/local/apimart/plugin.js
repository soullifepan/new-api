// APIMart image-task integration. Keep this outside plugins/tasks: it is a
// local, uploadable extension rather than an embedded upstream plugin.
const nanoBananaModels = new Map([
  ["nano-banana-am", { upstream: "gemini-2.5-flash-image-preview-official", resolutions: ["1k"], maxImages: 1, credits: { "1k": 0.312 } }],
  ["nano-banana-2-am", { upstream: "gemini-3.1-flash-image-preview-official", resolutions: ["0.5k", "1k", "2k", "4k"], maxImages: 1, credits: { "0.5k": 0.536, "1k": 0.536, "2k": 0.808, "4k": 1.208 } }],
  ["nano-banana-pro-am", { upstream: "gemini-3-pro-image-preview-official", resolutions: ["1k", "2k", "4k"], maxImages: 1, credits: { "1k": 1.072, "2k": 1.072, "4k": 1.92 } }],
  ["nano-banana-2-lite-am", { upstream: "gemini-3.1-flash-lite-image", resolutions: ["1k"], maxImages: 4, credits: { "1k": 0.32 } }],
  ["nano-banana-2-1-am", { upstream: "gemini-nano-banana-2.1", resolutions: ["1k", "2k", "4k"], maxImages: 4, credits: { "1k": 0.2688, "2k": 0.4032, "4k": 0.9072 } }],
  ["nano-banana-2-1-ext-am", { upstream: "gemini-nano-banana-2.1-ext", resolutions: ["1k", "2k", "4k"], maxImages: 1 }],
  ["nano-banana-ext-am", { upstream: "gemini-2.5-flash-image-preview", resolutions: ["1k"], maxImages: 1 }],
  ["nano-banana-2-ext-am", { upstream: "gemini-3.1-flash-image-preview", resolutions: ["0.5k", "1k", "2k", "4k"], maxImages: 1 }],
  ["nano-banana-pro-ext-am", { upstream: "gemini-3-pro-image-preview", resolutions: ["1k", "2k", "4k"], maxImages: 1 }],
  ["nano-banana-2-lite-ext-am", { upstream: "gemini-3.1-flash-lite-image-ext", resolutions: ["1k"], maxImages: 4 }],
]);
const nanoBanana3Official = "nano-banana-3-am";
const nanoBanana3Ext = "nano-banana-3-ext-am";
const nanoBanana3OfficialCredits = { "1k": 0.2688, "2k": 0.4032, "4k": 0.9072, "8k": 2.7216, svg: 0.4 };
const seedream55Model = "seedream-5-5-am";
const seedream55FourKSizes = {
  auto: "2880x2880",
  "1:1": "2880x2880",
  "16:9": "3840x2160",
  "9:16": "2160x3840",
  "4:3": "3264x2448",
  "3:4": "2448x3264",
  "3:2": "3504x2336",
  "2:3": "2336x3504",
  "21:9": "4368x1872",
  "2:1": "4064x2032",
  "1:2": "2032x4064",
};
const museImage2ExtModel = "muse-image-2-ext-am";
const museImageLanguages = new Set(["zh", "en", "ja", "ko", "ru", "fr", "de", "id", "pt", "es"]);
const flux3Models = new Map([
  ["flux-3-image-am", "flux-3-image"],
  ["flux-3-image-klein-am", "flux-3-image-klein"],
]);
const flux3Ratios = new Set(["auto", "21:9", "2:1", "16:9", "3:2", "7:5", "4:3", "5:4", "1:1", "4:5", "3:4", "5:7", "2:3", "9:16", "1:2", "9:21"]);
const qwen3Models = new Map([
  ["qwen-image-3.0-am", "qwen-image-3.0"],
  ["qwen-image-3.0-pro-am", "qwen-image-3.0-pro"],
]);
const nanoBananaRatios = new Set(["auto", "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]);
const nanoBanana2Ratios = new Set([...nanoBananaRatios, "1:4", "4:1", "1:8", "8:1"]);
const nanoBananaFields = new Set(["model", "prompt", "size", "resolution", "n", "image_urls", "nsfw_check", "official_fallback", "google_search", "google_image_search"]);
const gpt25Models = new Map([
  ["gpt-image-2.5-ext-am", "gpt-image-2.5-ext"],
  ["gpt-image-2.5-flare-am", "gpt-image-2.5-flare"],
  ["gpt-image-2.5-sunburst-am", "gpt-image-2.5-sunburst"],
]);
const gpt25Ext = "gpt-image-2.5-ext-am";
// APIMart's per-image output token reference, ordered low/medium/high/xhigh/max:
// https://docs.apimart.ai/en/api-reference/images/gpt-image-2.5/generation
// Portrait sizes share the landscape budget. Keep pixels for exact-size requests,
// where the provider ignores resolution; do not extrapolate from image area.
const gpt25OutputSpecs = {
  "1k": {
    "1:1": { pixels: "1024x1024", tokens: [196, 439, 1756, 3122, 7024] },
    "3:2": { pixels: "1536x1024", tokens: [158, 343, 1372, 2459, 5488] },
    "4:3": { pixels: "1024x768", tokens: [134, 301, 1204, 2140, 4815] },
    "5:4": { pixels: "1280x1024", tokens: [173, 378, 1510, 2702, 6119] },
    "16:9": { pixels: "1536x864", tokens: [120, 280, 1078, 1917, 4312] },
    "2:1": { pixels: "2048x1024", tokens: [132, 295, 1180, 2098, 4720] },
    "21:9": { pixels: "2016x864", tokens: [105, 225, 943, 1617, 3682] },
    "3:1": { pixels: "1536x512", tokens: [56, 134, 535, 937, 2140] },
  },
  "2k": {
    "1:1": { pixels: "2048x2048", tokens: [397, 892, 3568, 6343, 14272] },
    "3:2": { pixels: "2048x1360", tokens: [211, 460, 1838, 3216, 7351] },
    "4:3": { pixels: "2048x1536", tokens: [247, 556, 2223, 3952, 8892] },
    "5:4": { pixels: "2560x2048", tokens: [377, 826, 3303, 5911, 13385] },
    "16:9": { pixels: "2048x1152", tokens: [157, 367, 1413, 2511, 5650] },
    "2:1": { pixels: "2688x1344", tokens: [180, 405, 1617, 2874, 6466] },
    "21:9": { pixels: "2688x1152", tokens: [143, 306, 1285, 2202, 5016] },
    "3:1": { pixels: "3072x1024", tokens: [103, 247, 988, 1729, 3952] },
  },
  "4k": {
    "1:1": { pixels: "2880x2880", tokens: [659, 1483, 5930, 10542, 23719] },
    "3:2": { pixels: "3520x2336", tokens: [450, 982, 3926, 6870, 15703] },
    "4:3": { pixels: "3312x2480", tokens: [491, 1104, 4413, 7845, 17650] },
    "5:4": { pixels: "3216x2576", tokens: [535, 1173, 4690, 8393, 19006] },
    "16:9": { pixels: "3840x2160", tokens: [371, 865, 3336, 5930, 13342] },
    "2:1": { pixels: "3840x1920", tokens: [300, 675, 2700, 4799, 10798] },
    "21:9": { pixels: "3840x1648", tokens: [234, 500, 2099, 3598, 8196] },
    "3:1": { pixels: "3840x1280", tokens: [139, 332, 1328, 2324, 5311] },
  },
};
// Documented 1:1 output tokens. These display examples exclude all input costs;
// they are not the reservation calculation or a fixed per-image billing contract.
const gpt25OutputExamples = Object.entries(gpt25OutputSpecs).flatMap(([resolution, specs]) => specs["1:1"].tokens.map((count, index) => ({
  label: "1:1 · " + resolution.toUpperCase() + " · " + ["low", "medium", "high", "xhigh", "max"][index] + " · 1张仅输出预估",
  facts: { upstream_credits: count * 24 / 100000 },
})));

// GPT Image 2.6 is an APIMart preview, not a live-service guarantee.
// Separate 2026-11-04 vendor snapshot: both official Flare/Sunburst model pages
// https://apimart.ai/model/gpt-image-2-6-{flare,sunburst}
// publish these tokens and the same effective credit rates. Never use 2.5's
// low/medium budgets. Protocol validation supports the complete documented
// request; estimates are replaced by validated actual task cost at completion.
const gpt26Models = new Map([
  ["gpt-image-2.6-flare-am", "gpt-image-2.6-flare"],
  ["gpt-image-2.6-sunburst-am", "gpt-image-2.6-sunburst"],
]);
// Ext is a per-image contract, independent of the ordinary GPT26 token tables.
// 2026-11-07 https://apimart.ai/zh/model/gpt-image-2-6 RSC pricing snapshot:
// version_resolution_paid_prices, Gold (8000 bps). The user approved Gold
// reservation estimates and settlement to actual USD cost; do not discount twice.
const gpt26Ext = "gpt-image-2.6-ext-am";
const gpt26ExtPrices = {
  flare: { "1k": 0.0085, "2k": 0.03, "4k": 0.04 },
  sunburst: { "1k": 0.0085, "2k": 0.03, "4k": 0.04 },
};
const gpt26ExtExamples = Object.entries(gpt26ExtPrices).flatMap(([version, prices]) => Object.entries(prices).map(([resolution, price]) => ({
  label: version + " · " + resolution.toUpperCase() + " · Gold estimate / 预扣估算",
  facts: { upstream_credits: price * 10, version, resolution },
})));
const gpt26TokenLimit = 1000000;
const gpt26OutputTokens = {
  "16:9": [504, 924, 1078, 1917, 4312],
  "16:9@2k": [660, 1212, 1413, 2511, 5650],
  "16:9@4k": [1559, 2855, 3336, 5930, 13342],
  "1:1": [824, 1449, 1756, 3122, 7024],
  "1:1@2k": [1668, 2944, 3568, 6343, 14272],
  "1:1@4k": [2768, 4894, 5930, 10542, 23719],
  "1:2": [555, 974, 1180, 2098, 4720],
  "1:2@2k": [756, 1337, 1617, 2874, 6466],
  "1:2@4k": [1260, 2228, 2700, 4799, 10798],
  "1:3": [236, 443, 535, 937, 2140],
  "1:3@2k": [433, 816, 988, 1729, 3952],
  "1:3@4k": [584, 1096, 1328, 2324, 5311],
  "21:9": [441, 743, 943, 1617, 3682],
  "21:9@2k": [601, 1010, 1285, 2202, 5016],
  "21:9@4k": [983, 1650, 2099, 3598, 8196],
  "2:1": [555, 974, 1180, 2098, 4720],
  "2:1@2k": [756, 1337, 1617, 2874, 6466],
  "2:1@4k": [1260, 2228, 2700, 4799, 10798],
  "2:3": [664, 1132, 1372, 2459, 5488],
  "2:3@2k": [887, 1518, 1838, 3216, 7351],
  "2:3@4k": [1890, 3241, 3926, 6870, 15703],
  "3:1": [236, 443, 535, 937, 2140],
  "3:1@2k": [433, 816, 988, 1729, 3952],
  "3:1@4k": [584, 1096, 1328, 2324, 5311],
  "3:2": [664, 1132, 1372, 2459, 5488],
  "3:2@2k": [887, 1518, 1838, 3216, 7351],
  "3:2@4k": [1890, 3241, 3926, 6870, 15703],
  "3:4": [563, 994, 1204, 2140, 4815],
  "3:4@2k": [1038, 1835, 2223, 3952, 8892],
  "3:4@4k": [2063, 3644, 4413, 7845, 17650],
  "4:3": [563, 994, 1204, 2140, 4815],
  "4:3@2k": [1038, 1835, 2223, 3952, 8892],
  "4:3@4k": [2063, 3644, 4413, 7845, 17650],
  "4:5": [727, 1248, 1510, 2702, 6119],
  "4:5@2k": [1584, 2726, 3303, 5911, 13385],
  "4:5@4k": [2247, 3871, 4690, 8393, 19006],
  "5:4": [727, 1248, 1510, 2702, 6119],
  "5:4@2k": [1584, 2726, 3303, 5911, 13385],
  "5:4@4k": [2247, 3871, 4690, 8393, 19006],
  "9:16": [504, 924, 1078, 1917, 4312],
  "9:16@2k": [660, 1212, 1413, 2511, 5650],
  "9:16@4k": [1559, 2855, 3336, 5930, 13342],
  "9:21": [441, 743, 943, 1617, 3682],
  "9:21@2k": [601, 1010, 1285, 2202, 5016],
  "9:21@4k": [983, 1650, 2099, 3598, 8196]
};
const gpt26OutputExamples = ["1k", "2k", "4k"].flatMap(resolution => ["low", "medium", "high", "xhigh", "max"].map((quality, index) => ({
  label: "1:1 " + resolution.toUpperCase() + " " + quality + " · ref output estimate / 仅参考图输出预估",
  facts: { upstream_credits: gpt26OutputTokens["1:1" + (resolution === "1k" ? "" : "@" + resolution)][index] * 240 / 1000000 },
})));
// The host accepts at most 16 examples per profile. Keep all 15 static/SVG
// reference quality/resolution entries and one representative GIF output sample.
// SVG authoring text and all inputs are excluded from these display-only prices.
gpt26OutputExamples.push({
  label: "GIF 9×512² low · output estimate / 仅输出预估",
  facts: { upstream_credits: 1172 * 240 / 1000000 },
});

export const meta = {
  apiVersion: 1,
  key: "am-image",
  name: "AM Image",
  icon: "text:AP",
  description: {
    en: "AM asynchronous image generation tasks",
    zh: "AM 异步图片生成任务",
  },
  version: "0.14.1",
  author: { name: "Tapcomfy" },
  fetchMode: "per_task",
  usageProfiles: (function () {
    const schemas = {
    "gpt-image-2.6-ext-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
      resolution: { enum: ["1k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
      version: { enum: ["flare", "sunburst"], description: { en: "Model version", zh: "模型版本" } },
    },
    "gpt-image-2.6-flare-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "gpt-image-2.6-sunburst-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "gpt-image-2.5-ext-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
      version: { enum: ["flare", "sunburst"], description: { en: "Model version", zh: "模型版本" } },
    },
    "gpt-image-2.5-flare-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "gpt-image-2.5-sunburst-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "nano-banana-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Estimated credits at submission, replaced by validated actual task deduction at completion.", zh: "提交时预扣估算积分，完成后按已校验的任务实际扣费多退少补。" } },
    },
    "nano-banana-2-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Estimated credits at submission, replaced by validated actual task deduction at completion.", zh: "提交时预扣估算积分，完成后按已校验的任务实际扣费多退少补。" } },
    },
    "nano-banana-pro-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Estimated credits at submission, replaced by validated actual task deduction at completion.", zh: "提交时预扣估算积分，完成后按已校验的任务实际扣费多退少补。" } },
    },
    "nano-banana-2-lite-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Estimated credits at submission, replaced by validated actual task deduction at completion.", zh: "提交时预扣估算积分，完成后按已校验的任务实际扣费多退少补。" } },
    },
    "nano-banana-2-1-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "nano-banana-2-1-ext-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "nano-banana-3-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Image generation credit unit price", zh: "图片生成积分单价" } },
    },
    "nano-banana-3-ext-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k", "4k", "8k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "nano-banana-ext-am": {
      images: { type: "number", unit: "count", description: { en: "Requested images, replaced by successful output count at completion.", zh: "提交时请求张数，完成后按实际成功张数结算。" } },
      resolution: { enum: ["1k"], description: { en: "Validated output resolution tier.", zh: "已校验的输出分辨率档位。" } },
    },
    "nano-banana-2-ext-am": {
      images: { type: "number", unit: "count", description: { en: "Requested images, replaced by successful output count at completion.", zh: "提交时请求张数，完成后按实际成功张数结算。" } },
      resolution: { enum: ["0.5k", "1k", "2k", "4k"], description: { en: "Validated output resolution tier.", zh: "已校验的输出分辨率档位。" } },
    },
    "nano-banana-pro-ext-am": {
      images: { type: "number", unit: "count", description: { en: "Requested images, replaced by successful output count at completion.", zh: "提交时请求张数，完成后按实际成功张数结算。" } },
      resolution: { enum: ["1k", "2k", "4k"], description: { en: "Validated output resolution tier.", zh: "已校验的输出分辨率档位。" } },
    },
    "nano-banana-2-lite-ext-am": {
      images: { type: "number", unit: "count", description: { en: "Requested images, replaced by successful output count at completion.", zh: "提交时请求张数，完成后按实际成功张数结算。" } },
      resolution: { enum: ["1k"], description: { en: "Lite always outputs and bills at 1K.", zh: "Lite 始终按 1K 输出和计费。" } },
    },
    "gpt-image-2-am": {
      images: { type: "number", unit: "count", description: { en: "Number of successfully generated images.", zh: "成功生成图片的数量。" } },
      resolution: { enum: ["default", "1k", "2k", "4k"], description: { en: "Requested output resolution tier.", zh: "请求的输出分辨率档位。" } },
      input_images: { type: "number", unit: "count", description: { en: "Number of input reference and mask images.", zh: "输入参考图和遮罩图数量。" } },
    },
    "gpt-image-2-official-am": {
      upstream_credits: { type: "number", unit: "credit", description: { en: "Estimated at submission and replaced by AM's completed task deduction.", zh: "提交时预估，任务完成后由 AM 实际扣减积分覆盖。" } },
    },
    "seedream-5-0-lite-am": {
      images: { type: "number", unit: "count", description: { en: "Validated requested output count.", zh: "已校验的请求输出数量。" } },
      resolution: { enum: ["2k", "3k", "4k"], description: { en: "Requested output resolution tier.", zh: "请求的输出分辨率档位。" } },
      input_images: { type: "number", unit: "count", description: { en: "Validated reference image count.", zh: "已校验的参考图数量。" } },
    },
    "seedream-5-0-pro-am": {
      resolution: { enum: ["1k", "1.5k", "2k"], description: { en: "Validated output billing tier; layer 1.5K is billed at the 1K rate.", zh: "已校验的输出计费档位；图层 1.5K 按 1K 费率计费。" } },
      standard_images: { type: "number", unit: "count", description: { en: "Standard-mode output image count.", zh: "标准模式输出图片数量。" } },
      layer_images: { type: "number", unit: "count", description: { en: "Layer-decomposition output image count.", zh: "图层拆分输出图片数量。" } },
      reference_images: { type: "number", unit: "count", description: { en: "Total validated input reference image count.", zh: "已校验的输入参考图总数。" } },
    },
    "seedream-5-5-am": {
      resolution: { enum: ["1k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
      standard_images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Standard image generation unit price", zh: "标准图片生成单价" } },
      layer_images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Layer decomposition image unit price", zh: "图层拆解图片单价" } },
      reference_images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Reference image input unit price", zh: "参考图输入单价" } },
    },
    "muse-image-2-ext-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "flux-3-image-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["768sq", "1k", "1.5k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "flux-3-image-klein-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["768sq", "1k", "1.5k", "2k", "4k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "qwen-image-3.0-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "qwen-image-3.0-pro-am": {
      images: { type: "number", unit: "count", unitLabel: { en: "image", zh: "张" }, description: { en: "Image generation unit price", zh: "图片生成单价" } },
      resolution: { enum: ["1k", "2k"], description: { en: "Output resolution", zh: "输出分辨率" } },
    },
    "z-image-turbo-am": {
      images: { type: "number", unit: "count", description: { en: "Fixed requested output count.", zh: "固定的请求输出数量。" } },
      resolution: { enum: ["1k", "2k"], description: { en: "Requested output resolution tier.", zh: "请求的输出分辨率档位。" } },
      prompt_extend: { type: "boolean", description: { en: "Whether paid prompt rewriting was requested.", zh: "是否请求付费提示词改写。" } },
    },
    };
    const examples = {
    "gpt-image-2.6-ext-am": gpt26ExtExamples,
    "gpt-image-2.6-flare-am": gpt26OutputExamples,
    "gpt-image-2.6-sunburst-am": gpt26OutputExamples,
    "gpt-image-2.5-ext-am": ["flare", "sunburst"].flatMap(version => ["1k", "2k", "4k"].map(resolution => ({ label: version + " · " + resolution.toUpperCase(), facts: { images: 1, version, resolution } }))),
    "gpt-image-2.5-flare-am": gpt25OutputExamples,
    "gpt-image-2.5-sunburst-am": gpt25OutputExamples,
    "nano-banana-am": [{ label: "1K · 1 image (estimate)", facts: { upstream_credits: 0.312 } }],
    "nano-banana-2-am": [
      { label: "0.5K · 1 image (estimate)", facts: { upstream_credits: 0.536 } },
      { label: "1K · 1 image (estimate)", facts: { upstream_credits: 0.536 } },
      { label: "2K · 1 image (estimate)", facts: { upstream_credits: 0.808 } },
      { label: "4K · 1 image (estimate)", facts: { upstream_credits: 1.208 } },
    ],
    "nano-banana-pro-am": [
      { label: "1K · 1 image (estimate)", facts: { upstream_credits: 1.072 } },
      { label: "2K · 1 image (estimate)", facts: { upstream_credits: 1.072 } },
      { label: "4K · 1 image (estimate)", facts: { upstream_credits: 1.92 } },
    ],
    "nano-banana-2-lite-am": [{ label: "1K · 1 image (estimate)", facts: { upstream_credits: 0.32 } }, { label: "1K · 4 images (estimate)", facts: { upstream_credits: 1.28 } }],
    "nano-banana-2-1-am": [
      { label: "1K · 1 image (estimate)", facts: { upstream_credits: 0.2688 } },
      { label: "2K · 1 image (estimate)", facts: { upstream_credits: 0.4032 } },
      { label: "4K · 1 image (estimate)", facts: { upstream_credits: 0.9072 } },
      { label: "4K · 4 images (estimate)", facts: { upstream_credits: 3.6288 } },
    ],
    "nano-banana-2-1-ext-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
    ],
    "nano-banana-3-am": [
      { label: "1K · 1 image (estimate)", facts: { upstream_credits: 0.2688 } },
      { label: "2K · 1 image (estimate)", facts: { upstream_credits: 0.4032 } },
      { label: "4K · 1 image (estimate)", facts: { upstream_credits: 0.9072 } },
      { label: "8K · 1 image (estimate)", facts: { upstream_credits: 2.7216 } },
      { label: "SVG · 1 task (estimate)", facts: { upstream_credits: 0.4 } },
    ],
    "nano-banana-3-ext-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
      { label: "8K · 1 image", facts: { images: 1, resolution: "8k" } },
    ],
    "nano-banana-ext-am": [{ label: "1K · 1 image", facts: { images: 1, resolution: "1k" } }],
    "nano-banana-2-ext-am": [
      { label: "0.5K · 1 image", facts: { images: 1, resolution: "0.5k" } },
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
    ],
    "nano-banana-pro-ext-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
    ],
    "nano-banana-2-lite-ext-am": [{ label: "1K · 1 image", facts: { images: 1, resolution: "1k" } }, { label: "1K · 4 images", facts: { images: 4, resolution: "1k" } }],
    "seedream-5-0-lite-am": [{ label: "2K · 1 image", facts: { images: 1, resolution: "2k", input_images: 0 } }],
    "seedream-5-0-pro-am": [{ label: "Standard · 1K", facts: { resolution: "1k", standard_images: 1, layer_images: 0, reference_images: 0 } }, { label: "Standard · 1.5K", facts: { resolution: "1.5k", standard_images: 1, layer_images: 0, reference_images: 0 } }, { label: "Standard · 2K", facts: { resolution: "2k", standard_images: 1, layer_images: 0, reference_images: 0 } }, { label: "Layer · 1K", facts: { resolution: "1k", standard_images: 0, layer_images: 17, reference_images: 1 } }, { label: "Layer · 1.5K", facts: { resolution: "1.5k", standard_images: 0, layer_images: 17, reference_images: 1 } }, { label: "Layer · 2K", facts: { resolution: "2k", standard_images: 0, layer_images: 17, reference_images: 1 } }],
    "seedream-5-5-am": [
      { label: "Standard · 1K", facts: { resolution: "1k", standard_images: 1, layer_images: 0, reference_images: 0 } },
      { label: "Standard · 2K", facts: { resolution: "2k", standard_images: 1, layer_images: 0, reference_images: 0 } },
      { label: "Standard · 4K", facts: { resolution: "4k", standard_images: 1, layer_images: 0, reference_images: 0 } },
      { label: "Layer · 1K · 30 images", facts: { resolution: "1k", standard_images: 0, layer_images: 30, reference_images: 1 } },
      { label: "Layer · 2K · 30 images", facts: { resolution: "2k", standard_images: 0, layer_images: 30, reference_images: 1 } },
    ],
    "muse-image-2-ext-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
    ],
    "flux-3-image-am": [
      { label: "768SQ · 1 image", facts: { images: 1, resolution: "768sq" } },
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "1.5K · 1 image", facts: { images: 1, resolution: "1.5k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
    ],
    "flux-3-image-klein-am": [
      { label: "768SQ · 1 image", facts: { images: 1, resolution: "768sq" } },
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "1.5K · 1 image", facts: { images: 1, resolution: "1.5k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "4K · 1 image", facts: { images: 1, resolution: "4k" } },
    ],
    "qwen-image-3.0-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "2K · 6 images", facts: { images: 6, resolution: "2k" } },
    ],
    "qwen-image-3.0-pro-am": [
      { label: "1K · 1 image", facts: { images: 1, resolution: "1k" } },
      { label: "2K · 1 image", facts: { images: 1, resolution: "2k" } },
      { label: "2K · 6 images", facts: { images: 6, resolution: "2k" } },
    ],
    "z-image-turbo-am": [{ label: "1K · 1 image", facts: { images: 1, resolution: "1k", prompt_extend: false } }],
    };
    return Object.keys(schemas).map(function (model) {
      return { models: [model], schema: schemas[model], examples: examples[model] || [] };
    });
  }()),
  // api.apib.ai is the configured API entrypoint. APIMart-compatible image
  // results may still be served from the legacy upload/CDN hosts.
  allowedHosts: ["api.apib.ai", "upload.apimart.ai", "cdn.apimart.ai"],
  // Keep only explicit APIMart aliases here. Standard model names must remain
  // available to ordinary channels without being classified as task models.
  models: [
    ...gpt25Models.keys(),
    ...gpt26Models.keys(),
    gpt26Ext,
    "nano-banana-am",
    "nano-banana-2-am",
    "nano-banana-pro-am",
    "nano-banana-2-lite-am",
    "nano-banana-2-1-am",
    "nano-banana-2-1-ext-am",
    nanoBanana3Official,
    nanoBanana3Ext,
    "nano-banana-ext-am",
    "nano-banana-2-ext-am",
    "nano-banana-pro-ext-am",
    "nano-banana-2-lite-ext-am",
    "gpt-image-2-am",
    "gpt-image-2-official-am",
    "seedream-5-0-lite-am",
    "seedream-5-0-pro-am",
    seedream55Model,
    museImage2ExtModel,
    ...flux3Models.keys(),
    ...qwen3Models.keys(),
    "z-image-turbo-am",
  ],
  routes: [
    { method: "POST", path: "/studio/v1/tasks", type: "submit", models: [
      "gpt-image-2.5-ext-am", "gpt-image-2.5-flare-am", "gpt-image-2.5-sunburst-am",
      "gpt-image-2.6-flare-am", "gpt-image-2.6-sunburst-am", "gpt-image-2.6-ext-am",
      "nano-banana-am", "nano-banana-2-am", "nano-banana-pro-am", "nano-banana-2-lite-am",
      "nano-banana-2-1-am", "nano-banana-2-1-ext-am", "nano-banana-3-am", "nano-banana-3-ext-am",
      "nano-banana-ext-am", "nano-banana-2-ext-am", "nano-banana-pro-ext-am", "nano-banana-2-lite-ext-am",
      "gpt-image-2-am", "gpt-image-2-official-am",
      "seedream-5-0-lite-am", "seedream-5-0-pro-am", "seedream-5-5-am",
      "muse-image-2-ext-am",
      "flux-3-image-am", "flux-3-image-klein-am",
      "qwen-image-3.0-am", "qwen-image-3.0-pro-am",
      "z-image-turbo-am",
    ], decode: "decodeStudioSubmit", render: "renderStudioSubmitted" },
    { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderStudioTask" },
  ],
};

const GPT_BASE_RATIOS = ["1:1", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5", "16:9", "9:16", "2:1", "1:2", "3:1", "1:3", "21:9", "9:21"];
const GPT_25_EXT_RATIOS = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9"];
const GPT_26_EXT_RATIOS = ["auto", "1:1", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5", "16:9", "9:16", "21:9"];
const NB_RATIOS_11 = ["auto", "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
const NB_RATIOS_15 = [...NB_RATIOS_11, "1:4", "4:1", "1:8", "8:1"];
const NB_EXTREME_RATIO_1K_RULES = ["1:4", "4:1", "1:8", "8:1"].map(function (ratio) {
  return { when: { size: ratio }, lock_params: { resolution: "1K" } };
});
const SEEDREAM_RATIOS = ["auto", "1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "2:1", "1:2", "21:9"];
const MUSE_IMAGE_RATIOS = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"];
const FLUX3_RATIOS = ["auto", "1:1", "21:9", "2:1", "16:9", "3:2", "7:5", "4:3", "5:4", "4:5", "3:4", "5:7", "2:3", "9:16", "1:2", "9:21"];
const ZIMAGE_RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"];

function intRange(min, max) {
  const out = [];
  for (let i = min; i <= max; i++) out.push(i);
  return out;
}

const IMAGE_CATALOG_SPECS = {
  "gpt-image-2-am": {
    resolutions: ["1k", "2k", "4k"], ratios: GPT_BASE_RATIOS, quantities: [1], maxImages: 15,
    extraParams: [],
  },
  "gpt-image-2-official-am": {
    resolutions: ["1k", "2k", "4k"], ratios: GPT_BASE_RATIOS, quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "quality", type: "enum", default: "auto", options: ["auto", "low", "medium", "high"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "output_compression", type: "number", default: 100, min: 0, max: 100, step: 1, label: { "en-US": "Output Compression", "zh-CN": "输出压缩" } },
      { key: "mask_url", type: "string", default: "", label: { "en-US": "Mask URL", "zh-CN": "遮罩 URL" } },
    ],
  },
  "gpt-image-2.5-flare-am": {
    resolutions: ["1K", "2K", "4K"], ratios: ["auto", ...GPT_BASE_RATIOS], quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "quality", type: "enum", default: "auto", options: ["auto", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "output_compression", type: "number", default: 100, min: 0, max: 100, step: 1, label: { "en-US": "Output Compression", "zh-CN": "输出压缩" } },
      { key: "moderation", type: "enum", default: "low", options: ["low", "auto"], label: { "en-US": "Moderation", "zh-CN": "审核策略" } },
      { key: "custom_size", type: "string", default: "", label: { "en-US": "Custom Size", "zh-CN": "自定义尺寸" } },
    ],
  },
  "gpt-image-2.5-sunburst-am": {
    resolutions: ["1K", "2K", "4K"], ratios: ["auto", ...GPT_BASE_RATIOS], quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "quality", type: "enum", default: "auto", options: ["auto", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "output_compression", type: "number", default: 100, min: 0, max: 100, step: 1, label: { "en-US": "Output Compression", "zh-CN": "输出压缩" } },
      { key: "moderation", type: "enum", default: "low", options: ["low", "auto"], label: { "en-US": "Moderation", "zh-CN": "审核策略" } },
      { key: "custom_size", type: "string", default: "", label: { "en-US": "Custom Size", "zh-CN": "自定义尺寸" } },
    ],
  },
  "gpt-image-2.5-ext-am": {
    resolutions: ["1K", "2K", "4K"], ratios: GPT_25_EXT_RATIOS, quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "version", type: "enum", default: "flare", options: ["flare", "sunburst"], label: { "en-US": "Version", "zh-CN": "版本" } },
    ],
  },
  "gpt-image-2.6-flare-am": {
    resolutions: ["2k", "1k", "4k"], ratios: ["1:1", "auto", "follow_input", ...GPT_BASE_RATIOS.slice(1)], quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "quality", type: "enum", default: "low", options: ["auto", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp", "gif", "svg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "output_compression", type: "number", min: 0, max: 100, step: 1, label: { "en-US": "Output Compression", "zh-CN": "输出压缩" } },
      { key: "moderation", type: "enum", default: "low", options: ["low", "auto"], label: { "en-US": "Moderation", "zh-CN": "审核策略" } },
      { key: "custom_size", type: "string", default: "", label: { "en-US": "Custom Size", "zh-CN": "自定义尺寸" } },
      { key: "mask_url", type: "string", default: "", label: { "en-US": "Mask URL", "zh-CN": "遮罩 URL" } },
      { key: "markup_url", type: "string", default: "", label: { "en-US": "Markup URL", "zh-CN": "标注图 URL" } },
      { key: "markup", type: "object", label: { "en-US": "Markup", "zh-CN": "标注配置" } },
      { key: "complexity", type: "enum", default: "", options: ["", "low", "medium", "high"], label: { "en-US": "Complexity", "zh-CN": "复杂度" } },
      { key: "safety_identifier", type: "string", default: "", label: { "en-US": "Safety Identifier", "zh-CN": "安全标识" } },
      { key: "frame_count", type: "number", min: 2, max: 16, step: 1, label: { "en-US": "Frame Count", "zh-CN": "GIF 帧数" } },
      { key: "frame_duration_ms", type: "number", min: 20, step: 1, label: { "en-US": "Frame Duration (ms)", "zh-CN": "GIF 帧间隔（毫秒）" } },
      { key: "svg_model", type: "string", default: "", label: { "en-US": "SVG Model", "zh-CN": "SVG 模型" } },
      { key: "svg_reasoning_effort", type: "enum", default: "", options: ["", "none", "minimal", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "SVG Reasoning Effort", "zh-CN": "SVG 推理强度" } },
      { key: "svg", type: "object", label: { "en-US": "SVG Options", "zh-CN": "SVG 配置" } },
    ],
  },
  "gpt-image-2.6-sunburst-am": {
    resolutions: ["2k", "1k", "4k"], ratios: ["1:1", "auto", "follow_input", ...GPT_BASE_RATIOS.slice(1)], quantities: [1, 2, 3, 4], maxImages: 16,
    extraParams: [
      { key: "quality", type: "enum", default: "low", options: ["auto", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp", "gif", "svg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "output_compression", type: "number", min: 0, max: 100, step: 1, label: { "en-US": "Output Compression", "zh-CN": "输出压缩" } },
      { key: "moderation", type: "enum", default: "low", options: ["low", "auto"], label: { "en-US": "Moderation", "zh-CN": "审核策略" } },
      { key: "custom_size", type: "string", default: "", label: { "en-US": "Custom Size", "zh-CN": "自定义尺寸" } },
      { key: "mask_url", type: "string", default: "", label: { "en-US": "Mask URL", "zh-CN": "遮罩 URL" } },
      { key: "markup_url", type: "string", default: "", label: { "en-US": "Markup URL", "zh-CN": "标注图 URL" } },
      { key: "markup", type: "object", label: { "en-US": "Markup", "zh-CN": "标注配置" } },
      { key: "complexity", type: "enum", default: "", options: ["", "low", "medium", "high"], label: { "en-US": "Complexity", "zh-CN": "复杂度" } },
      { key: "safety_identifier", type: "string", default: "", label: { "en-US": "Safety Identifier", "zh-CN": "安全标识" } },
      { key: "frame_count", type: "number", min: 2, max: 16, step: 1, label: { "en-US": "Frame Count", "zh-CN": "GIF 帧数" } },
      { key: "frame_duration_ms", type: "number", min: 20, step: 1, label: { "en-US": "Frame Duration (ms)", "zh-CN": "GIF 帧间隔（毫秒）" } },
      { key: "svg_model", type: "string", default: "", label: { "en-US": "SVG Model", "zh-CN": "SVG 模型" } },
      { key: "svg_reasoning_effort", type: "enum", default: "", options: ["", "none", "minimal", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "SVG Reasoning Effort", "zh-CN": "SVG 推理强度" } },
      { key: "svg", type: "object", label: { "en-US": "SVG Options", "zh-CN": "SVG 配置" } },
    ],
  },
  "gpt-image-2.6-ext-am": {
    resolutions: ["1k", "2k", "4k"], ratios: GPT_26_EXT_RATIOS, quantities: [1], maxImages: 16,
    extraParams: [
      { key: "version", type: "enum", default: "flare", options: ["flare", "sunburst"], label: { "en-US": "Version", "zh-CN": "版本" } },
      { key: "quality", type: "enum", default: "", options: ["", "auto", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "Quality", "zh-CN": "图片质量" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "webp", "gif", "svg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "complexity", type: "enum", default: "", options: ["", "low", "medium", "high"], label: { "en-US": "Complexity", "zh-CN": "复杂度" } },
      { key: "svg_model", type: "string", default: "", label: { "en-US": "SVG Model", "zh-CN": "SVG 模型" } },
      { key: "svg_reasoning_effort", type: "enum", default: "", options: ["", "none", "minimal", "low", "medium", "high", "xhigh", "max"], label: { "en-US": "SVG Reasoning Effort", "zh-CN": "SVG 推理强度" } },
      { key: "svg", type: "object", label: { "en-US": "SVG Options", "zh-CN": "SVG 配置" } },
    ],
  },
  "nano-banana-am": { resolutions: ["1K"], ratios: NB_RATIOS_11, quantities: [1], maxImages: 14, extraParams: [] },
  "nano-banana-ext-am": { resolutions: ["1K"], ratios: NB_RATIOS_11, quantities: [1], maxImages: 14, extraParams: [] },
  "nano-banana-2-am": { resolutions: ["0.5K", "1K", "2K", "4K"], ratios: NB_RATIOS_15, quantities: [1], maxImages: 14, extraParams: [] },
  "nano-banana-2-ext-am": { resolutions: ["0.5K", "1K", "2K", "4K"], ratios: NB_RATIOS_15, quantities: [1], maxImages: 14, extraParams: [], rules: NB_EXTREME_RATIO_1K_RULES },
  "nano-banana-2-1-am": { resolutions: ["1K", "2K", "4K"], ratios: NB_RATIOS_15, quantities: [1, 2, 3, 4], maxImages: 14, extraParams: [] },
  "nano-banana-2-1-ext-am": { resolutions: ["1K", "2K", "4K"], ratios: NB_RATIOS_15, quantities: [1], maxImages: 14, extraParams: [], rules: NB_EXTREME_RATIO_1K_RULES },
  "nano-banana-3-am": {
    resolutions: ["1K", "2K", "4K", "8K"], ratios: NB_RATIOS_15, quantities: [1, 2, 3, 4], maxImages: 14, maxVideos: 10, maxDocuments: 10,
    capabilities: ["text_to_image", "image_to_image", "image_inpainting", "image_upscale", "image_layer_decomposition"],
    capabilityInputSlots: {
      text_to_image: { images: { min: 0, max: 0 }, videos: { min: 0, max: 10 }, documents: { min: 0, max: 10 }, text: { required: true } },
      image_to_image: { images: { min: 1, max: 14 }, videos: { min: 0, max: 10 }, documents: { min: 0, max: 10 }, text: { required: true } },
      image_inpainting: { images: { min: 1, max: 14 }, mask: { min: 1, max: 1 }, text: { required: true } },
      image_upscale: { images: { min: 1, max: 14 }, text: { required: false } },
      image_layer_decomposition: { images: { min: 1, max: 1 }, text: { required: true } },
    },
    rules: [
      { when: { capability: "image_upscale" }, override_prompt_required: false },
    ],
    extraParams: [
      { key: "thinking_level", type: "enum", default: "medium", options: ["minimal", "medium", "high"], label: { "en-US": "Thinking Level", "zh-CN": "推理深度" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "svg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "media_resolution", type: "enum", default: "high", options: ["low", "medium", "high", "ultra_high"], label: { "en-US": "Media Resolution", "zh-CN": "参考图细节" } },
      { key: "task", type: "enum", default: "", options: ["", "upscale", "svg"], label: { "en-US": "Task Mode", "zh-CN": "任务模式" } },
      { key: "layer_decomposition", type: "boolean", default: false, label: { "en-US": "Layer Decomposition", "zh-CN": "图层拆解" } },
      { key: "google_search", type: "boolean", default: false, label: { "en-US": "Google Web Search", "zh-CN": "网页搜索" } },
      { key: "google_image_search", type: "boolean", default: false, label: { "en-US": "Google Image Search", "zh-CN": "图片搜索" } },
      { key: "system_instruction", type: "string", default: "", label: { "en-US": "System Instruction", "zh-CN": "系统指令" } },
      { key: "mask_url", type: "string", default: "", label: { "en-US": "Mask URL", "zh-CN": "遮罩 URL" } },
    ],
  },
  "nano-banana-3-ext-am": {
    resolutions: ["1K", "2K", "4K", "8K"], ratioField: "aspect_ratio", ratios: NB_RATIOS_15, quantities: [1], maxImages: 14, maxVideos: 10, maxDocuments: 10,
    capabilities: ["text_to_image", "image_to_image", "image_upscale", "image_layer_decomposition"],
    capabilityInputSlots: {
      text_to_image: { images: { min: 0, max: 0 }, videos: { min: 0, max: 10 }, documents: { min: 0, max: 10 }, text: { required: true } },
      image_to_image: { images: { min: 1, max: 14 }, videos: { min: 0, max: 10 }, documents: { min: 0, max: 10 }, text: { required: true } },
      image_upscale: { images: { min: 1, max: 14 }, text: { required: false } },
      image_layer_decomposition: { images: { min: 0, max: 14 }, text: { required: true } },
    },
    rules: [
      { when: { capability: "image_upscale" }, override_prompt_required: false },
    ],
    extraParams: [
      { key: "thinking_level", type: "enum", default: "medium", options: ["minimal", "medium", "high"], label: { "en-US": "Thinking Level", "zh-CN": "推理深度" } },
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg", "svg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "media_resolution", type: "enum", default: "high", options: ["low", "medium", "high", "ultra_high"], label: { "en-US": "Media Resolution", "zh-CN": "参考图细节" } },
      { key: "generation_type", type: "enum", default: "", options: ["", "upscale", "svg_layering"], label: { "en-US": "Generation Type", "zh-CN": "生成模式" } },
      { key: "layer_decomposition", type: "boolean", default: false, label: { "en-US": "Layer Decomposition", "zh-CN": "图层拆解" } },
      { key: "google_search", type: "boolean", default: false, label: { "en-US": "Google Web Search", "zh-CN": "网页搜索" } },
      { key: "image_search", type: "boolean", default: false, label: { "en-US": "Image Search", "zh-CN": "图片搜索" } },
      { key: "system_instruction", type: "string", default: "", label: { "en-US": "System Instruction", "zh-CN": "系统指令" } },
    ],
  },
  "nano-banana-pro-am": { resolutions: ["1K", "2K", "4K"], ratios: NB_RATIOS_11, quantities: [1], maxImages: 14, extraParams: [] },
  "nano-banana-pro-ext-am": { resolutions: ["1K", "2K", "4K"], ratios: NB_RATIOS_11, quantities: [1], maxImages: 14, extraParams: [] },
  "nano-banana-2-lite-am": { resolutions: ["1K"], ratios: NB_RATIOS_11, quantities: [1, 2, 3, 4], maxImages: 14, extraParams: [] },
  "nano-banana-2-lite-ext-am": { resolutions: ["1K"], ratios: NB_RATIOS_11, quantities: [1, 2, 3, 4], maxImages: 14, extraParams: [] },
  "seedream-5-0-lite-am": {
    resolutions: ["2K", "3K", "4K"], ratios: SEEDREAM_RATIOS, quantities: intRange(1, 15), maxImages: 14,
    extraParams: [
      { key: "output_format", type: "enum", default: "jpeg", options: ["jpeg", "png"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
    ],
  },
  "seedream-5-0-pro-am": {
    resolutions: ["1.5K", "1K", "2K"], ratios: SEEDREAM_RATIOS, quantities: [1], maxImages: 10,
    capabilities: ["text_to_image", "image_to_image", "image_layer_decomposition"],
    capabilityInputSlots: {
      text_to_image: { images: { min: 0, max: 0 }, text: { required: true } },
      image_to_image: { images: { min: 1, max: 10 }, text: { required: true } },
      image_layer_decomposition: { images: { min: 1, max: 1 }, text: { required: false } },
    },
    extraParams: [],
  },
  "seedream-5-5-am": {
    resolutions: ["2K", "1K", "1.5K", "4K"], ratios: SEEDREAM_RATIOS, quantities: [1], maxImages: 10,
    capabilities: ["text_to_image", "image_to_image", "image_layer_decomposition"],
    capabilityInputSlots: {
      text_to_image: { images: { min: 0, max: 0 }, text: { required: true } },
      image_to_image: { images: { min: 1, max: 10 }, text: { required: true } },
      image_layer_decomposition: { images: { min: 1, max: 1 }, text: { required: false } },
    },
    extraParams: [
      { key: "background", type: "enum", default: "auto", options: ["auto", "opaque", "transparent"], label: { "en-US": "Background", "zh-CN": "背景" } },
      { key: "output_format", type: "enum", default: "png", options: ["png", "jpeg"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
      { key: "layer_decomposition", type: "boolean", default: false, label: { "en-US": "Layer Decomposition", "zh-CN": "图层拆解" } },
      { key: "layer_decomposition_options", type: "object", label: { "en-US": "Layer Decomposition Options", "zh-CN": "图层拆解配置" } },
      { key: "watermark", type: "boolean", default: false, label: { "en-US": "Watermark", "zh-CN": "添加水印" } },
    ],
  },
  "muse-image-2-ext-am": {
    resolutions: ["1K", "2K"], ratios: MUSE_IMAGE_RATIOS, quantities: [1], maxImages: 10,
    capabilities: ["text_to_image", "image_to_image"],
    extraParams: [
      { key: "language", type: "enum", default: "", options: ["", "zh", "en", "ja", "ko", "ru", "fr", "de", "id", "pt", "es"], label: { "en-US": "Language", "zh-CN": "错误语言" } },
    ],
  },
  "flux-3-image-am": {
    resolutions: ["1K", "768SQ", "1.5K", "2K", "4K"], ratios: FLUX3_RATIOS, quantities: [1], maxImages: 10,
    capabilities: ["text_to_image", "image_to_image"],
    extraParams: [
      { key: "safety_tolerance", type: "number", default: 2, min: 0, max: 4, step: 1, label: { "en-US": "Safety Tolerance", "zh-CN": "安全容忍度" } },
      { key: "grounding", type: "boolean", default: true, label: { "en-US": "Web Grounding", "zh-CN": "联网搜索" } },
    ],
  },
  "flux-3-image-klein-am": {
    resolutions: ["1K", "768SQ", "1.5K", "2K", "4K"], ratios: FLUX3_RATIOS, quantities: [1], maxImages: 10,
    capabilities: ["text_to_image", "image_to_image"],
    extraParams: [
      { key: "safety_tolerance", type: "number", default: 2, min: 0, max: 4, step: 1, label: { "en-US": "Safety Tolerance", "zh-CN": "安全容忍度" } },
      { key: "seed", type: "number", min: 0, max: 4294967295, step: 1, label: { "en-US": "Seed", "zh-CN": "随机种子" } },
      { key: "steps", type: "number", default: 16, min: 1, max: 16, step: 1, label: { "en-US": "Steps", "zh-CN": "生成步数" } },
      { key: "output_format", type: "enum", default: "jpeg", options: ["jpeg", "png"], label: { "en-US": "Output Format", "zh-CN": "输出格式" } },
    ],
  },
  "qwen-image-3.0-am": {
    resolutions: ["1K", "2K"], ratios: ZIMAGE_RATIOS, quantities: [1, 2, 3, 4, 5, 6], maxImages: 3,
    capabilities: ["text_to_image", "image_to_image"],
    extraParams: [
      { key: "negative_prompt", type: "string", default: "", label: { "en-US": "Negative Prompt", "zh-CN": "反向提示词" } },
      { key: "prompt_extend", type: "boolean", default: false, label: { "en-US": "Prompt Extend", "zh-CN": "提示词改写" } },
      { key: "prompt_extend_mode", type: "enum", default: "", options: ["", "direct", "agent"], label: { "en-US": "Prompt Extend Mode", "zh-CN": "改写模式" } },
    ],
  },
  "qwen-image-3.0-pro-am": {
    resolutions: ["1K", "2K"], ratios: ZIMAGE_RATIOS, quantities: [1, 2, 3, 4, 5, 6], maxImages: 3,
    capabilities: ["text_to_image", "image_to_image"],
    extraParams: [
      { key: "negative_prompt", type: "string", default: "", label: { "en-US": "Negative Prompt", "zh-CN": "反向提示词" } },
      { key: "prompt_extend", type: "boolean", default: false, label: { "en-US": "Prompt Extend", "zh-CN": "提示词改写" } },
      { key: "prompt_extend_mode", type: "enum", default: "", options: ["", "direct", "agent"], label: { "en-US": "Prompt Extend Mode", "zh-CN": "改写模式" } },
    ],
  },
  "z-image-turbo-am": {
    resolutions: ["1K", "2K"], ratios: ZIMAGE_RATIOS, quantities: [1], maxImages: 0,
    capabilities: ["text_to_image"],
    capabilityInputSlots: {
      text_to_image: { images: { min: 0, max: 0 }, text: { required: true } },
    },
    extraParams: [
      { key: "prompt_extend", type: "boolean", default: false, label: { "en-US": "Prompt Extend", "zh-CN": "提示词扩展" } },
    ],
  },
};

function studioImageCatalogModel(id) {
  let brandId = "openai";
  let brandName = "OpenAI";
  let enName = id;
  let zhName = id;
  let isNew = false;
  if (id.startsWith("nano-banana")) {
    brandId = "google";
    brandName = "Google";
    if (id === nanoBanana3Official) {
      enName = "Nano Banana 3";
      zhName = "Nano Banana 3";
    } else if (id === nanoBanana3Ext) {
      enName = "Nano Banana 3 Ext";
      zhName = "Nano Banana 3 Ext";
    } else {
      enName = "Nano Banana (" + id + ")";
      zhName = "Nano Banana (" + id + ")";
    }
    isNew = id.includes("2-1") || id.includes("pro") || id.startsWith("nano-banana-3");
  } else if (id.startsWith("seedream")) {
    brandId = "bytedance";
    brandName = "ByteDance";
    enName = id === seedream55Model ? "Seedream 5.5" : id === "seedream-5-0-pro-am" ? "Seedream 5.0 Pro" : "Seedream 5.0 Lite";
    zhName = id === seedream55Model ? "豆包 Seedream 5.5" : id === "seedream-5-0-pro-am" ? "豆包 Seedream 5.0 Pro" : "豆包 Seedream 5.0 Lite";
    isNew = true;
  } else if (id === museImage2ExtModel) {
    brandId = "muse";
    brandName = "Muse";
    enName = "Muse Image 2.0 Ext";
    zhName = "Muse Image 2.0 Ext";
    isNew = true;
  } else if (flux3Models.has(id)) {
    brandId = "bfl";
    brandName = "Black Forest Labs";
    enName = id === "flux-3-image-klein-am" ? "FLUX 3 Image Klein" : "FLUX 3 Image";
    zhName = id === "flux-3-image-klein-am" ? "FLUX 3 Image Klein" : "FLUX 3 Image";
    isNew = true;
  } else if (qwen3Models.has(id)) {
    brandId = "alibaba";
    brandName = "Alibaba";
    enName = id === "qwen-image-3.0-pro-am" ? "Qwen Image 3.0 Pro" : "Qwen Image 3.0";
    zhName = id === "qwen-image-3.0-pro-am" ? "通义千问 Qwen Image 3.0 Pro" : "通义千问 Qwen Image 3.0";
    isNew = true;
  } else if (id === "z-image-turbo-am") {
    brandId = "zhipu";
    brandName = "Zhipu";
    enName = "Z-Image Turbo";
    zhName = "Z-Image Turbo";
  } else {
    enName = "GPT Image (" + id + ")";
    zhName = "GPT 绘图 (" + id + ")";
    isNew = id.includes("2.6");
  }
  const spec = IMAGE_CATALOG_SPECS[id] || {
    resolutions: ["1k", "2k", "4k"],
    ratios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
    quantities: [1],
    maxImages: 14,
    extraParams: [],
  };
  const capabilities = spec.capabilities || ["text_to_image", "image_to_image"];
  const maxCount = spec.quantities[spec.quantities.length - 1];
  const ratioField = spec.ratioField || "size";
  const defaultRatio = spec.ratios.includes("1:1") ? "1:1" : spec.ratios[0];
  const qualityParam = spec.extraParams.find(function (p) { return p.key === "quality"; });
  const inputSlots = [];
  if (spec.maxImages > 0) {
    inputSlots.push({ key: "images", type: "image", required: false, min_count: 0, max_count: spec.maxImages, accept: ["image/*"] });
  }
  if (spec.maxVideos > 0) {
    inputSlots.push({ key: "videos", type: "video", required: false, min_count: 0, max_count: spec.maxVideos, accept: ["video/*"] });
  }
  if (spec.maxDocuments > 0) {
    inputSlots.push({ key: "documents", type: "document", required: false, min_count: 0, max_count: spec.maxDocuments, accept: ["application/pdf", "text/*"] });
  }
  const capabilityInputSlots = spec.capabilityInputSlots || {
    text_to_image: { images: { min: 0, max: 0 }, text: { required: true } },
    image_to_image: { images: { min: 1, max: spec.maxImages }, text: { required: true } },
  };
  const params = spec.extraParams.slice();
  return {
    id: id,
    display_name: { "en-US": enName, "zh-CN": zhName },
    brand_id: brandId,
    brand_name: brandName,
    kind: "image",
    protocol: "studio_task_v1",
    endpoint: "/studio/v1/tasks",
    is_new: isNew,
    capabilities: capabilities,
    canvas_slots: {
      aspect_ratio: { options: spec.ratios, default: defaultRatio },
      quality: qualityParam ? { options: qualityParam.options, default: qualityParam.default } : null,
      count: { min: spec.quantities[0], max: maxCount, default: spec.quantities[0], options: spec.quantities },
      input_slots: inputSlots,
      capability_input_slots: capabilityInputSlots,
    },
    resolution_matrix: {
      strategy: "split",
      axes: {
        quality_axis: { api_field: "resolution", default: spec.resolutions[0], options: spec.resolutions },
        ratio_axis: { api_field: ratioField, default: defaultRatio, options: spec.ratios },
        aspect_ratio_axis: { api_field: ratioField, default: defaultRatio, options: spec.ratios },
        quantity_axis: { api_field: "n", unit: "张", default: spec.quantities[0], options: spec.quantities },
      },
    },
    parameters: params,
    rules: spec.rules || [],
  };
}

export const studioCatalog = {
  models: meta.models.map(studioImageCatalogModel),
};

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function object(value, errorMessage) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(errorMessage);
  return value;
}

function isDeclaredModel(model) {
  return meta.models.includes(model);
}

function billingResolution(value) {
  const resolution = trimmed(value).toLowerCase();
  return ["1k", "2k", "4k"].includes(resolution) ? resolution : "default";
}

const gptImage2Sizes = new Set([
  "auto", "1:1", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5",
  "16:9", "9:16", "2:1", "1:2", "3:1", "1:3", "21:9", "9:21",
]);

function isSupportedGPTImage2Size(value) {
  const size = trimmed(value).toLowerCase();
  if (gptImage2Sizes.has(size)) return true;
  const match = /^(\d{1,4})x(\d{1,4})$/i.exec(size);
  if (!match) return false;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width >= 1 && width <= 3840 && height >= 1 && height <= 3840;
}

function isOfficialGPTImage2(model) {
  return ["gpt-image-2-official", "gpt-image-2-official-am"].includes(trimmed(model));
}

function officialQuality(value) {
  const quality = trimmed(value).toLowerCase();
  return quality === "medium" || quality === "high" ? quality : "low";
}

function inputImageCount(request) {
  const references = Array.isArray(request.image_urls) ? request.image_urls.length : 0;
  return references + (trimmed(request.mask_url) ? 1 : 0);
}

function estimateOfficialCredits(request) {
  const resolution = billingResolution(request.resolution) === "default" ? "1k" : billingResolution(request.resolution);
  const perImage = {
    low: { "1k": 0.06, "2k": 0.12, "4k": 0.2 },
    medium: { "1k": 0.53, "2k": 1.07, "4k": 1.78 },
    high: { "1k": 2.11, "2k": 4.28, "4k": 7.12 },
  };
  const images = request.n === undefined ? 1 : request.n;
  return images * perImage[officialQuality(request.quality)][resolution] + inputImageCount(request) * 0.154;
}

const seedreamRatios = new Set(["auto", "1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "2:1", "1:2", "21:9"]);
const zImageRatios = new Set(["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"]);

function boolean(value, name) {
  if (typeof value !== "boolean") throw new Error(name + " must be a boolean");
  return value;
}

function imageURLs(value, maximum) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maximum || value.some(function (url) { return !trimmed(url); })) {
    throw new Error("image_urls must contain at most " + maximum + " non-empty URLs");
  }
  return value.slice();
}

function normalizedRatio(value, ratios, errorMessage) {
  const size = trimmed(value).toLowerCase();
  const normalized = /^(\d{1,2})x(\d{1,2})$/.test(size) ? size.replace("x", ":") : size;
  if (!ratios.has(normalized)) throw new Error(errorMessage);
  return normalized;
}

function normalizedNanoBananaRatio(value, model, resolution) {
  const ratio = normalizedRatio(value, nanoBanana2Ratios, "unsupported Nano Banana ratio");
  const extremeRatio = ["1:4", "4:1", "1:8", "8:1"].includes(ratio);
  if ((model === "nano-banana-2-1-ext-am" || model === "nano-banana-2-ext-am") && extremeRatio && resolution !== "1k") {
    throw new Error("unsupported Nano Banana ratio for resolution");
  }
  if (!["nano-banana-2-ext-am", "nano-banana-2-am", "nano-banana-2-1-am", "nano-banana-2-1-ext-am"].includes(model) && extremeRatio) {
    throw new Error("unsupported Nano Banana ratio");
  }
  return ratio;
}

function normalizedProSize(value) {
  const size = trimmed(value).toLowerCase().replace("×", "x");
  if (seedreamRatios.has(size) || ["1k", "1.5k", "2k"].includes(size)) return { value: size, pixels: 0 };
  const match = /^(\d+)x(\d+)$/.exec(size);
  if (!match) throw new Error("size must be auto, a supported ratio or tier, or valid pixel dimensions");
  const width = Number(match[1]);
  const height = Number(match[2]);
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels) || pixels < 921600 || pixels > 4624220 || width / height < 1 / 16 || width / height > 16) {
    throw new Error("pixel size must contain 921600 to 4624220 pixels with an aspect ratio from 1:16 to 16:1");
  }
  return { value: width + "x" + height, pixels: pixels };
}

function isNewV14Model(model) {
  return model === nanoBanana3Official || model === nanoBanana3Ext || model === seedream55Model || model === museImage2ExtModel || flux3Models.has(model) || qwen3Models.has(model);
}

function isHttpURL(url) {
  return /^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(url);
}

function base64DecodedBytes(encoded, label) {
  if (!encoded.length || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error(label + " has invalid Base64 encoding");
  }
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  return encoded.length / 4 * 3 - padding;
}

function validatedURLList(value, name, maxCount, allowDataURL, maxDataBytes) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maxCount || value.some(function (u) { return !trimmed(u); })) {
    throw new Error(name + " must contain at most " + maxCount + " non-empty URLs");
  }
  let totalBytes = 0;
  const out = [];
  for (const raw of value) {
    const url = raw.trim();
    if (isHttpURL(url)) {
      out.push(url);
      continue;
    }
    if (allowDataURL && /^data:/i.test(url)) {
      const comma = url.indexOf(",");
      if (comma < 0 || !/;base64$/i.test(url.slice(0, comma))) {
        throw new Error(name + " must contain HTTP(S) URLs or Base64 Data URLs");
      }
      const bytes = base64DecodedBytes(url.slice(comma + 1), name);
      if (maxDataBytes && bytes > maxDataBytes) {
        throw new Error(name + " entry exceeds size limit");
      }
      totalBytes += bytes;
      out.push(url);
      continue;
    }
    throw new Error(name + " must contain valid " + (allowDataURL ? "HTTP(S) or Base64 Data URLs" : "HTTP(S) URLs"));
  }
  return { urls: out, totalBytes: totalBytes };
}

function isGIFImageRef(url) {
  if (/^data:image\/gif;base64,/i.test(url)) return true;
  if (/^data:/i.test(url)) {
    const comma = url.indexOf(",");
    return comma >= 0 && /^R0lGOD/.test(url.slice(comma + 1));
  }
  return /\.gif(?:[?#]|$)/i.test(url);
}

function normalizeNanoBanana3Official(request) {
  const allowed = new Set([
    "model", "prompt", "task", "thinking_level", "size", "resolution", "background",
    "output_format", "mime_type", "n", "image_urls", "media_resolution", "mask_url", "mask",
    "layer_decomposition", "google_search", "google_image_search", "system_instruction",
    "video_urls", "document_urls", "nsfw_check",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + nanoBanana3Official + ": " + key);
  }
  const task = request.task === undefined ? "" : trimmed(request.task).toLowerCase();
  if (task && !["upscale", "svg"].includes(task)) throw new Error("task must be upscale or svg");
  let outputFormat = request.output_format === undefined ? undefined : trimmed(request.output_format).toLowerCase();
  if (outputFormat === "jpg") outputFormat = "jpeg";
  if (outputFormat !== undefined && !["png", "jpeg", "svg"].includes(outputFormat)) {
    throw new Error("output_format must be png, jpeg, or svg");
  }
  const mimeType = request.mime_type === undefined ? undefined : trimmed(request.mime_type).toLowerCase();
  if (mimeType !== undefined && !["image/png", "image/jpeg"].includes(mimeType)) {
    throw new Error("mime_type must be image/png or image/jpeg");
  }
  if (outputFormat && mimeType && ((outputFormat === "png" && mimeType !== "image/png") || (outputFormat === "jpeg" && mimeType !== "image/jpeg") || outputFormat === "svg")) {
    throw new Error("output_format and mime_type must specify the same format");
  }
  const isUpscale = task === "upscale";
  const isSvg = task === "svg" || outputFormat === "svg";
  if (isUpscale && isSvg) throw new Error("task upscale cannot be combined with output_format svg");
  const layerDecomp = request.layer_decomposition === undefined ? false : boolean(request.layer_decomposition, "layer_decomposition");
  const maskUrl = request.mask_url !== undefined ? trimmed(request.mask_url) : undefined;
  const maskAlias = request.mask !== undefined ? trimmed(request.mask) : undefined;
  if (request.mask_url !== undefined && !maskUrl) throw new Error("mask_url must be a non-empty URL");
  if (request.mask !== undefined && !maskAlias) throw new Error("mask must be a non-empty URL");
  if (maskUrl && maskAlias && maskUrl !== maskAlias) throw new Error("mask_url and mask must match");
  const effectiveMask = maskUrl || maskAlias;
  const isMasked = Boolean(effectiveMask);
  if (layerDecomp && (isUpscale || isSvg || isMasked)) {
    throw new Error("layer_decomposition cannot be combined with task or mask_url");
  }
  if (isMasked && (isUpscale || isSvg)) {
    throw new Error("mask_url cannot be combined with task");
  }
  const imgResult = validatedURLList(request.image_urls, "image_urls", 14, true, 20 * 1024 * 1024);
  if (imgResult && imgResult.totalBytes > 64 * 1024 * 1024) {
    throw new Error("image_urls total size must not exceed 64 MB");
  }
  const images = imgResult ? imgResult.urls : undefined;
  const videoResult = validatedURLList(request.video_urls, "video_urls", 10, false, 0);
  const docResult = validatedURLList(request.document_urls, "document_urls", 10, false, 0);
  const hasMultimodal = Boolean((videoResult && videoResult.urls.length) || (docResult && docResult.urls.length));
  const googleSearch = request.google_search === undefined ? false : boolean(request.google_search, "google_search");
  const googleImageSearch = request.google_image_search === undefined ? false : boolean(request.google_image_search, "google_image_search");
  if (googleImageSearch && !googleSearch) throw new Error("google_image_search requires google_search: true");
  if ((googleSearch || googleImageSearch) && (isUpscale || isSvg || isMasked || layerDecomp || hasMultimodal)) {
    throw new Error("google_search is only supported for standard generation");
  }
  if (hasMultimodal && (isUpscale || isSvg || isMasked || layerDecomp)) {
    throw new Error("video_urls and document_urls are only supported for standard generation");
  }
  const prompt = request.prompt === undefined ? "" : trimmed(request.prompt);
  if (isUpscale) {
    if (prompt) throw new Error("prompt must be omitted or empty for upscale");
    if (!images || !images.length) throw new Error("upscale requires 1 to 14 image_urls");
  } else if (isSvg) {
    if (!prompt && (!images || !images.length)) throw new Error("prompt is required for svg when image_urls is omitted");
    if (images && images.some(isGIFImageRef)) throw new Error("GIF reference images are not supported for svg");
  } else if (layerDecomp) {
    if (!prompt) throw new Error("prompt is required for layer_decomposition");
    if (!images || !images.length) throw new Error("layer_decomposition requires image_urls");
  } else if (isMasked) {
    if (!prompt) throw new Error("prompt is required for masked editing");
    if (!images || !images.length) throw new Error("mask_url requires image_urls");
  } else if (!prompt) {
    throw new Error("prompt is required");
  }
  const count = request.n === undefined ? 1 : request.n;
  if (!Number.isInteger(count) || count < 1 || count > 4) throw new Error("n must be an integer between 1 and 4");
  const rawRes = request.resolution === undefined ? undefined : trimmed(request.resolution).toLowerCase();
  let resolution = rawRes;
  if (isUpscale) {
    if (!["2k", "4k", "8k"].includes(resolution)) throw new Error("upscale requires resolution 2k, 4k, or 8k");
  } else if (isSvg) {
    resolution = resolution || "2k";
    if (!["1k", "2k"].includes(resolution)) throw new Error("svg resolution must be 1k or 2k");
  } else if (layerDecomp) {
    resolution = resolution || "2k";
    if (!["1k", "2k"].includes(resolution)) throw new Error("layer_decomposition resolution must be 1k or 2k");
  } else if (isMasked) {
    if (resolution !== undefined && !["1k", "2k"].includes(resolution)) throw new Error("masked editing resolution must be 1k or 2k");
  } else {
    resolution = resolution || "1k";
    if (!["1k", "2k", "4k", "8k"].includes(resolution)) throw new Error("resolution must be 1k, 2k, 4k, or 8k");
  }
  if (count !== 1 && (resolution === "8k" || isUpscale || isSvg || layerDecomp || googleSearch || hasMultimodal)) {
    throw new Error("n must be 1 for 8k, upscale, svg, layer_decomposition, search, or multimodal inputs");
  }
  const output = { model: nanoBanana3Official, n: count };
  if (prompt) output.prompt = prompt;
  if (task) output.task = task;
  if (resolution !== undefined) output.resolution = resolution;
  if (request.size !== undefined) {
    const ratio = normalizedRatio(request.size, nanoBanana2Ratios, "unsupported Nano Banana 3 size");
    if (isMasked) throw new Error("size must be omitted for masked editing");
    if (isUpscale && ratio !== "auto") throw new Error("size must be omitted or auto for upscale");
    output.size = ratio;
  } else if (!isUpscale && !isMasked) {
    output.size = "auto";
  }
  if (request.thinking_level !== undefined) {
    if (isUpscale) throw new Error("thinking_level must be omitted for upscale");
    const level = trimmed(request.thinking_level).toLowerCase();
    if (!["minimal", "medium", "high"].includes(level)) throw new Error("thinking_level must be minimal, medium, or high");
    output.thinking_level = level;
  }
  if (request.background !== undefined) {
    const bg = trimmed(request.background).toLowerCase();
    if (!["auto", "transparent", "opaque"].includes(bg)) throw new Error("background must be auto, transparent, or opaque");
    if (isMasked || layerDecomp) throw new Error("background must be omitted for masked editing and layer_decomposition");
    if ((isUpscale || isSvg) && bg !== "auto") throw new Error("background must be auto or omitted for upscale and svg");
    if (bg === "transparent" && (outputFormat === "jpeg" || mimeType === "image/jpeg")) {
      throw new Error("transparent background requires png output_format");
    }
    output.background = bg;
  }
  if (outputFormat !== undefined) {
    if (layerDecomp && outputFormat !== "png") throw new Error("layer_decomposition only supports png output_format");
    output.output_format = outputFormat;
  }
  if (mimeType !== undefined) output.mime_type = mimeType;
  if (request.media_resolution !== undefined) {
    if (isUpscale || isSvg) throw new Error("media_resolution must be omitted for upscale and svg");
    const mr = trimmed(request.media_resolution).toLowerCase();
    if (!["low", "medium", "high", "ultra_high"].includes(mr)) throw new Error("media_resolution must be low, medium, high, or ultra_high");
    output.media_resolution = mr;
  }
  if (images && images.length) output.image_urls = images;
  if (effectiveMask) output.mask_url = effectiveMask;
  if (layerDecomp) output.layer_decomposition = true;
  if (request.google_search !== undefined) output.google_search = googleSearch;
  if (request.google_image_search !== undefined) output.google_image_search = googleImageSearch;
  if (request.system_instruction !== undefined) {
    if (typeof request.system_instruction !== "string" || Array.from(request.system_instruction).length > 20000) {
      throw new Error("system_instruction must be a string of at most 20000 characters");
    }
    if (request.system_instruction.trim()) output.system_instruction = request.system_instruction;
  }
  if (videoResult && videoResult.urls.length) output.video_urls = videoResult.urls;
  if (docResult && docResult.urls.length) output.document_urls = docResult.urls;
  if (request.nsfw_check !== undefined) output.nsfw_check = boolean(request.nsfw_check, "nsfw_check");
  return output;
}

function nanoBanana3OfficialUsage(request) {
  if (request.task === "svg" || request.output_format === "svg") {
    return { upstream_credits: nanoBanana3OfficialCredits.svg };
  }
  if (request.task === "upscale") {
    return { upstream_credits: nanoBanana3OfficialCredits[request.resolution] * (request.image_urls ? request.image_urls.length : 1) };
  }
  if (request.layer_decomposition === true) {
    return { upstream_credits: nanoBanana3OfficialCredits[request.resolution || "2k"] * 7 };
  }
  const tier = request.resolution || (request.mask_url ? "2k" : "1k");
  return { upstream_credits: nanoBanana3OfficialCredits[tier] * (request.n || 1) };
}

function normalizeNanoBanana3Ext(request) {
  const allowed = new Set([
    "model", "prompt", "image_urls", "system_instruction", "document_urls", "video_url",
    "generation_type", "task", "layer_decomposition", "resolution", "aspect_ratio", "size",
    "background", "output_format", "thinking_level", "media_resolution", "google_search",
    "image_search", "n", "nsfw_check",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + nanoBanana3Ext + ": " + key);
  }
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  if (request.nsfw_check !== undefined && boolean(request.nsfw_check, "nsfw_check")) {
    throw new Error("nsfw_check must be false for per-image Nano Banana 3 Ext billing");
  }
  const genType = request.generation_type === undefined ? "" : trimmed(request.generation_type).toLowerCase();
  if (genType && !["generate", "upscale", "svg_layering"].includes(genType)) {
    throw new Error("generation_type must be generate, upscale, or svg_layering");
  }
  const taskAlias = request.task === undefined ? "" : trimmed(request.task).toLowerCase();
  if (taskAlias && taskAlias !== "svg_layering") throw new Error("task must be svg_layering");
  let outputFormat = request.output_format === undefined ? undefined : trimmed(request.output_format).toLowerCase();
  if (outputFormat === "jpg") outputFormat = "jpeg";
  if (outputFormat !== undefined && !["png", "jpeg", "svg"].includes(outputFormat)) {
    throw new Error("output_format must be png, jpeg, or svg");
  }
  const isUpscale = genType === "upscale";
  const isSvg = genType === "svg_layering" || taskAlias === "svg_layering" || outputFormat === "svg";
  if (isUpscale && isSvg) throw new Error("upscale cannot be combined with svg_layering");
  const layerDecomp = request.layer_decomposition === undefined ? false : boolean(request.layer_decomposition, "layer_decomposition");
  if (layerDecomp && (isUpscale || isSvg)) throw new Error("layer_decomposition cannot be combined with upscale or svg_layering");
  const imgResult = validatedURLList(request.image_urls, "image_urls", 14, true, 10 * 1024 * 1024);
  const images = imgResult ? imgResult.urls : undefined;
  const prompt = request.prompt === undefined ? "" : trimmed(request.prompt);
  if (isUpscale) {
    if (prompt) throw new Error("prompt must be omitted for upscale");
    if (!images || !images.length) throw new Error("upscale requires 1 to 14 image_urls");
  } else if (isSvg) {
    if (!prompt && (!images || !images.length)) throw new Error("prompt is required for svg_layering when image_urls is omitted");
    if (images && images.some(isGIFImageRef)) throw new Error("GIF reference images are not supported for svg_layering");
  } else if (!prompt) {
    throw new Error("prompt is required");
  }
  const rawRes = request.resolution === undefined ? undefined : trimmed(request.resolution).toLowerCase();
  let resolution = rawRes;
  if (isUpscale) {
    resolution = resolution || "2k";
    if (!["2k", "4k", "8k"].includes(resolution)) throw new Error("upscale resolution must be 2k, 4k, or 8k");
  } else if (isSvg) {
    resolution = resolution || "1k";
    if (!["1k", "2k"].includes(resolution)) throw new Error("svg_layering resolution must be 1k or 2k");
  } else {
    resolution = resolution || "1k";
    if (!["1k", "2k", "4k", "8k"].includes(resolution)) throw new Error("resolution must be 1k, 2k, 4k, or 8k");
  }
  const sizeVal = request.size === undefined ? undefined : normalizedRatio(request.size, nanoBanana2Ratios, "unsupported aspect_ratio");
  const aspectVal = request.aspect_ratio === undefined ? undefined : normalizedRatio(request.aspect_ratio, nanoBanana2Ratios, "unsupported aspect_ratio");
  if (sizeVal !== undefined && aspectVal !== undefined && sizeVal !== aspectVal) {
    throw new Error("size and aspect_ratio must match");
  }
  const ratio = aspectVal !== undefined ? aspectVal : sizeVal;
  if (isUpscale && ratio !== undefined && ratio !== "auto") {
    throw new Error("aspect_ratio must be omitted for upscale");
  }
  const output = { model: nanoBanana3Ext, resolution: resolution };
  if (prompt) output.prompt = prompt;
  if (isUpscale) output.generation_type = "upscale";
  else if (isSvg) output.generation_type = "svg_layering";
  else if (genType === "generate") output.generation_type = "generate";
  if (layerDecomp) output.layer_decomposition = true;
  if (!isUpscale && ratio !== undefined) output.aspect_ratio = ratio;
  if (images && images.length) output.image_urls = images;
  if (request.background !== undefined) {
    if (isUpscale) throw new Error("background must be omitted for upscale");
    const bg = trimmed(request.background).toLowerCase();
    if (!["auto", "opaque", "transparent"].includes(bg)) throw new Error("background must be auto, opaque, or transparent");
    if (isSvg && bg === "transparent") throw new Error("svg_layering does not support transparent background");
    if (bg === "transparent" && outputFormat === "jpeg") throw new Error("transparent background requires png output_format");
    output.background = bg;
  }
  if (outputFormat !== undefined) {
    if (!isSvg && outputFormat === "svg") throw new Error("output_format svg requires svg_layering");
    output.output_format = outputFormat;
  }
  if (request.thinking_level !== undefined) {
    if (isUpscale) throw new Error("thinking_level must be omitted for upscale");
    const level = trimmed(request.thinking_level).toLowerCase();
    if (!["minimal", "medium", "high"].includes(level)) throw new Error("thinking_level must be minimal, medium, or high");
    output.thinking_level = level;
  }
  if (request.media_resolution !== undefined) {
    if (isUpscale) throw new Error("media_resolution must be omitted for upscale");
    const mr = trimmed(request.media_resolution).toLowerCase();
    if (!["low", "medium", "high", "ultra_high"].includes(mr)) throw new Error("media_resolution must be low, medium, high, or ultra_high");
    if (isSvg && mr !== "high") throw new Error("svg_layering only supports media_resolution high");
    if (images && images.length) output.media_resolution = mr;
  }
  if (request.google_search !== undefined) {
    const gs = boolean(request.google_search, "google_search");
    if (gs && (isUpscale || isSvg)) throw new Error("google_search is not supported for upscale or svg_layering");
    if (!isUpscale && !isSvg) output.google_search = gs;
  }
  if (request.image_search !== undefined) {
    const is = boolean(request.image_search, "image_search");
    if (is && (isUpscale || isSvg)) throw new Error("image_search is not supported for upscale or svg_layering");
    if (!isUpscale && !isSvg) output.image_search = is;
  }
  if (request.system_instruction !== undefined) {
    if (isUpscale || isSvg) throw new Error("system_instruction is not supported for upscale or svg_layering");
    if (typeof request.system_instruction !== "string") throw new Error("system_instruction must be a string");
    if (request.system_instruction.trim()) output.system_instruction = request.system_instruction;
  }
  if (request.document_urls !== undefined) {
    if (isUpscale || isSvg) throw new Error("document_urls is not supported for upscale or svg_layering");
    const docs = validatedURLList(request.document_urls, "document_urls", 10, false, 0);
    if (docs && docs.urls.length) output.document_urls = docs.urls;
  }
  if (request.video_url !== undefined) {
    if (isUpscale || isSvg) throw new Error("video_url is not supported for upscale or svg_layering");
    const rawVideos = typeof request.video_url === "string" ? [request.video_url] : request.video_url;
    const vids = validatedURLList(rawVideos, "video_url", 10, false, 0);
    if (vids && vids.urls.length) output.video_url = typeof request.video_url === "string" ? vids.urls[0] : vids.urls;
  }
  if (request.nsfw_check !== undefined) output.nsfw_check = false;
  return output;
}

function nanoBanana3ExtMode(request) {
  if (request.generation_type === "upscale") return "upscale";
  if (request.generation_type === "svg_layering" || request.output_format === "svg") return "svg";
  if (request.layer_decomposition === true) return "layer";
  return "standard";
}

function nanoBanana3ExtUsage(request) {
  const mode = nanoBanana3ExtMode(request);
  if (mode === "upscale") return { images: request.image_urls ? request.image_urls.length : 1, resolution: request.resolution };
  if (mode === "svg") return { images: 2, resolution: request.resolution };
  return { images: 1, resolution: request.resolution };
}

function parseSeedream55Size(value) {
  const size = trimmed(value).toLowerCase().replace("×", "x");
  if (size === "4k") throw new Error("seedream-5-5 has no 4K tier name; pass exact pixel dimensions in size and omit resolution");
  if (["auto", "1k", "1.5k", "2k"].includes(size)) return { kind: "tier", value: size, pixels: 0 };
  const ratioNorm = /^(\d{1,2})x(\d{1,2})$/.test(size) ? size.replace("x", ":") : size;
  if (seedreamRatios.has(ratioNorm)) return { kind: "ratio", value: ratioNorm, pixels: 0 };
  const match = /^(\d+)x(\d+)$/.exec(size);
  if (!match) throw new Error("size must be auto, a supported tier/ratio, or valid pixel dimensions");
  const width = Number(match[1]);
  const height = Number(match[2]);
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels) || pixels < 921600 || pixels > 8294400 || width / height < 1 / 16 || width / height > 16) {
    throw new Error("pixel size must contain 921600 to 8294400 pixels with an aspect ratio from 1:16 to 16:1");
  }
  return { kind: "pixels", value: width + "x" + height, pixels: pixels };
}

function seedream55PixelTier(pixels) {
  if (pixels <= 2610000) return "1k";
  if (pixels <= 4624220) return "2k";
  return "4k";
}

function normalizeSeedream55(request) {
  const allowed = new Set([
    "model", "prompt", "image_urls", "size", "resolution", "background", "output_format",
    "n", "watermark", "optimize_prompt_options", "layer_decomposition",
    "layer_decomposition_options", "nsfw_check",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + seedream55Model + ": " + key);
  }
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  if (request.nsfw_check !== undefined && boolean(request.nsfw_check, "nsfw_check")) {
    throw new Error("nsfw_check must be false for per-image Seedream 5.5 billing");
  }
  const layerDecomp = request.layer_decomposition === undefined ? false : boolean(request.layer_decomposition, "layer_decomposition");
  if (!layerDecomp && request.layer_decomposition_options !== undefined) {
    throw new Error("layer_decomposition_options requires layer_decomposition: true");
  }
  const prompt = trimmed(request.prompt);
  if (!prompt && !layerDecomp) throw new Error("prompt is required");
  const imgResult = validatedURLList(request.image_urls, "image_urls", 10, true, 30 * 1024 * 1024);
  const images = imgResult ? imgResult.urls : undefined;
  if (layerDecomp && (!images || images.length !== 1)) {
    throw new Error("layer_decomposition requires exactly 1 input image");
  }
  const output = { model: seedream55Model };
  if (prompt) output.prompt = prompt;
  if (images && images.length) output.image_urls = images;
  if (request.output_format !== undefined) {
    const fmt = trimmed(request.output_format).toLowerCase();
    if (!["png", "jpeg"].includes(fmt)) throw new Error("output_format must be png or jpeg");
    output.output_format = fmt;
  }
  if (request.background !== undefined) {
    if (layerDecomp) throw new Error("background must be omitted when layer_decomposition is true");
    const bg = trimmed(request.background).toLowerCase();
    if (!["auto", "transparent", "opaque"].includes(bg)) throw new Error("background must be auto, transparent, or opaque");
    if (bg === "transparent" && output.output_format === "jpeg") {
      throw new Error("cannot combine background=transparent with output_format=jpeg");
    }
    output.background = bg;
  }
  if (request.optimize_prompt_options !== undefined) {
    const opt = object(request.optimize_prompt_options, "optimize_prompt_options must be an object");
    if (Object.keys(opt).some(function (k) { return k !== "mode"; }) || trimmed(opt.mode).toLowerCase() !== "standard") {
      throw new Error("optimize_prompt_options only supports mode standard");
    }
    output.optimize_prompt_options = { mode: "standard" };
  }
  if (request.watermark !== undefined) output.watermark = boolean(request.watermark, "watermark");
  if (request.nsfw_check !== undefined) output.nsfw_check = false;
  if (layerDecomp) {
    output.layer_decomposition = true;
    const rawSize = request.size === undefined ? undefined : trimmed(request.size).toLowerCase();
    const rawRes = request.resolution === undefined ? undefined : trimmed(request.resolution).toLowerCase();
    if (rawSize !== undefined && !["1k", "1.5k", "2k", "auto"].includes(rawSize)) {
      throw new Error("layer_decomposition only supports size 1k, 1.5k, 2k, or auto");
    }
    if (rawRes !== undefined && !["1k", "1.5k", "2k", "auto"].includes(rawRes)) {
      throw new Error("layer_decomposition only supports resolution 1k, 1.5k, 2k, or auto");
    }
    output.size = rawSize !== undefined ? rawSize : rawRes !== undefined ? rawRes : "auto";
    if (request.layer_decomposition_options !== undefined) {
      const opts = object(request.layer_decomposition_options, "invalid layer_decomposition_options");
      for (const k of Object.keys(opts)) {
        if (!["max_images", "text_recognition"].includes(k)) throw new Error("invalid layer_decomposition_options");
      }
      const normOpts = {};
      if (opts.max_images !== undefined) {
        if (!Number.isInteger(opts.max_images) || opts.max_images < 2 || opts.max_images > 100) {
          throw new Error("layer_decomposition_options.max_images must be within [2, 100]");
        }
        normOpts.max_images = opts.max_images;
      }
      if (opts.text_recognition !== undefined) {
        normOpts.text_recognition = boolean(opts.text_recognition, "text_recognition");
      }
      output.layer_decomposition_options = normOpts;
    }
    return output;
  }
  const parsedSize = request.size === undefined ? { kind: "tier", value: "2k", pixels: 0 } : parseSeedream55Size(request.size);
  output.size = parsedSize.value;
  if (request.resolution !== undefined) {
    const res = trimmed(request.resolution).toLowerCase();
    if (res === "4k") throw new Error("seedream-5-5 has no 4K resolution tier; pass exact pixel dimensions in size and omit resolution");
    if (!["1k", "1.5k", "2k"].includes(res)) throw new Error("resolution must be 1k, 1.5k, or 2k");
    if (parsedSize.kind === "pixels") throw new Error("omit resolution when using exact pixel dimensions in size");
    output.resolution = res;
  } else if (parsedSize.kind === "ratio") {
    output.resolution = "2k";
  }
  return output;
}

function seedream55Usage(request) {
  if (request.layer_decomposition === true) {
    const tier = request.size === "1k" || request.size === "1.5k" ? "1k" : "2k";
    const maxImages = request.layer_decomposition_options && request.layer_decomposition_options.max_images !== undefined
      ? request.layer_decomposition_options.max_images
      : 30;
    return { resolution: tier, standard_images: 0, layer_images: maxImages, reference_images: 1 };
  }
  const parsed = parseSeedream55Size(request.size || "2k");
  let tier = "2k";
  if (parsed.kind === "pixels") {
    tier = seedream55PixelTier(parsed.pixels);
  } else if (parsed.kind === "tier") {
    tier = parsed.value === "1k" || parsed.value === "1.5k" ? "1k" : "2k";
  } else {
    tier = request.resolution === "1k" || request.resolution === "1.5k" ? "1k" : "2k";
  }
  return { resolution: tier, standard_images: 1, layer_images: 0, reference_images: (request.image_urls || []).length };
}

function seedream55CompletedUsage(ctx, body) {
  const data = proCompletionData(body);
  const status = trimmed(data.status).toLowerCase();
  let submission = ctx && ctx.state && ctx.state.billing_usage;
  if (!submission && ctx && ctx.requestBody) {
    submission = seedream55Usage(normalizeSeedream55(ctx.requestBody));
  }
  if (!submission || !["1k", "2k", "4k"].includes(submission.resolution)) return null;
  if (["failed", "failure", "cancelled", "canceled"].includes(status)) {
    return { resolution: submission.resolution, standard_images: 0, layer_images: 0, reference_images: 0 };
  }
  if (!["completed", "success"].includes(status)) return null;
  const result = data.result;
  if (!result || typeof result !== "object" || Array.isArray(result)) return null;
  if (submission.layer_images > 0) {
    const urls = new Set();
    const images = Array.isArray(result.images) ? result.images : [];
    for (const item of images) {
      if (!item || typeof item !== "object") return null;
      const values = Array.isArray(item.url) ? item.url : typeof item.url === "string" ? [item.url] : [];
      for (const value of values) {
        const url = trimmed(value);
        if (!url) return null;
        urls.add(url);
      }
    }
    if (!urls.size || urls.size > submission.layer_images) return null;
    return { resolution: submission.resolution, standard_images: 0, layer_images: urls.size, reference_images: submission.reference_images };
  }
  let actualTier = submission.resolution;
  const firstImage = Array.isArray(result.images) && result.images[0];
  const reportedSize = firstImage && Array.isArray(firstImage.sizes) && typeof firstImage.sizes[0] === "string" ? firstImage.sizes[0].trim().toLowerCase() : "";
  const dimMatch = /^(\d+)x(\d+)$/.exec(reportedSize);
  if (dimMatch) {
    const pixels = Number(dimMatch[1]) * Number(dimMatch[2]);
    if (Number.isSafeInteger(pixels) && pixels > 0 && pixels <= 8294400) {
      actualTier = seedream55PixelTier(pixels);
    }
  }
  return { resolution: actualTier, standard_images: 1, layer_images: 0, reference_images: submission.reference_images };
}

function parseMuseRatio(value) {
  const s = trimmed(value).toLowerCase();
  if (s === "auto") return "auto";
  const norm = /^(\d{1,3})x(\d{1,3})$/.test(s) ? s.replace("x", ":") : s;
  const match = /^(\d+):(\d+)$/.exec(norm);
  if (!match) return null;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!w || !h || w / h < 0.25 || w / h > 4) return null;
  return w + ":" + h;
}

function parseMuseExactPixels(value) {
  const match = /^(\d+)x(\d+)$/i.exec(trimmed(value));
  if (!match) return null;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!w || !h || w / h < 0.25 || w / h > 4 || w * h < 262144) {
    throw new Error("exact pixel dimensions must have aspect ratio 1:4 to 4:1 and area at least 262144 pixels");
  }
  const aw = Math.ceil(w / 16) * 16;
  const ah = Math.ceil(h / 16) * 16;
  const alignedArea = aw * ah;
  if (alignedArea > 4608000) {
    throw new Error("aligned pixel area must not exceed 4608000 pixels");
  }
  return { value: w + "x" + h, tier: alignedArea <= 1250000 ? "1k" : "2k" };
}

function museAttachmentBytes(item, isImage) {
  const url = trimmed(item);
  if (!url) throw new Error("attachment URL must be non-empty");
  if (isHttpURL(url)) return 0;
  if (/^data:/i.test(url)) {
    const comma = url.indexOf(",");
    if (comma < 0 || !/;base64$/i.test(url.slice(0, comma))) throw new Error("invalid attachment Data URL");
    const bytes = base64DecodedBytes(url.slice(comma + 1), "attachment");
    if (!isImage && bytes > 40 * 1024 * 1024) throw new Error("non-image attachment exceeds 40 MiB");
    return bytes;
  }
  if (isImage) {
    return base64DecodedBytes(url, "image attachment");
  }
  throw new Error("non-image attachments must be HTTP(S) URLs or Base64 Data URLs");
}

function normalizeMuseImage2Ext(request) {
  const imgAliases = ["image_urls", "images", "image", "reference_image", "input_reference"];
  const allowed = new Set([
    "model", "prompt", ...imgAliases, "video_urls", "audio_urls", "document_urls",
    "aspect_ratio", "size", "resolution", "n", "language", "nsfw_check",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + museImage2ExtModel + ": " + key);
  }
  const prompt = trimmed(request.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  if (request.nsfw_check !== undefined && boolean(request.nsfw_check, "nsfw_check")) {
    throw new Error("nsfw_check must be false for per-image Muse Image 2.0 Ext billing");
  }
  const presentImgAliases = imgAliases.filter(function (k) { return request[k] !== undefined; });
  if (presentImgAliases.length > 1) throw new Error("use only one image input field");
  let images;
  if (presentImgAliases.length) {
    const raw = request[presentImgAliases[0]];
    const list = typeof raw === "string" ? [raw] : raw;
    if (!Array.isArray(list)) throw new Error("image_urls must be an array of strings");
    images = list.map(function (u) { return trimmed(u); });
  }
  const videos = request.video_urls === undefined ? undefined : (Array.isArray(request.video_urls) ? request.video_urls.map(trimmed) : null);
  const audios = request.audio_urls === undefined ? undefined : (Array.isArray(request.audio_urls) ? request.audio_urls.map(trimmed) : null);
  const docs = request.document_urls === undefined ? undefined : (Array.isArray(request.document_urls) ? request.document_urls.map(trimmed) : null);
  if (videos === null || audios === null || docs === null) throw new Error("media URL fields must be arrays");
  const totalAttachments = (images ? images.length : 0) + (videos ? videos.length : 0) + (audios ? audios.length : 0) + (docs ? docs.length : 0);
  if (totalAttachments > 10) throw new Error("total attachments must not exceed 10");
  let totalBytes = 0;
  for (const u of images || []) totalBytes += museAttachmentBytes(u, true);
  for (const u of videos || []) totalBytes += museAttachmentBytes(u, false);
  for (const u of audios || []) totalBytes += museAttachmentBytes(u, false);
  for (const u of docs || []) totalBytes += museAttachmentBytes(u, false);
  if (totalBytes > 100 * 1024 * 1024) throw new Error("total attachment raw bytes exceeds 100 MiB");

  const output = { model: museImage2ExtModel, prompt: prompt, n: 1 };
  if (images && images.length) output.image_urls = images;
  if (videos && videos.length) output.video_urls = videos;
  if (audios && audios.length) output.audio_urls = audios;
  if (docs && docs.length) output.document_urls = docs;
  if (request.language !== undefined) {
    const lang = trimmed(request.language).toLowerCase();
    if (!museImageLanguages.has(lang)) throw new Error("unsupported language");
    output.language = lang;
  }
  if (request.nsfw_check !== undefined) output.nsfw_check = false;

  const rawRes = request.resolution === undefined ? "" : trimmed(request.resolution).toLowerCase();
  if (!rawRes || rawRes === "auto" || rawRes === "1k") {
    output.resolution = "1k";
  } else if (rawRes === "2k" || rawRes === "4mp") {
    output.resolution = "2k";
  } else {
    const exact = parseMuseExactPixels(rawRes);
    if (!exact) throw new Error("resolution must be auto, 1k, 2k, 4mp, or exact pixel dimensions");
    if (request.aspect_ratio !== undefined || request.size !== undefined) {
      throw new Error("omit aspect_ratio and size when passing exact pixel dimensions in resolution");
    }
    output.resolution = exact.value;
    return output;
  }
  if (request.aspect_ratio !== undefined) {
    const ratio = parseMuseRatio(request.aspect_ratio);
    if (!ratio) throw new Error("aspect_ratio must be auto or an integer ratio between 1:4 and 4:1");
    output.aspect_ratio = ratio;
  }
  if (request.size !== undefined) {
    const sizeStr = trimmed(request.size).toLowerCase();
    const ratio = parseMuseRatio(sizeStr);
    if (ratio) {
      if (output.aspect_ratio !== undefined && output.aspect_ratio !== ratio) {
        throw new Error("size and aspect_ratio must match");
      }
      output.size = ratio;
    } else {
      const exact = parseMuseExactPixels(sizeStr);
      if (!exact) throw new Error("size must be auto, a ratio between 1:4 and 4:1, or valid pixel dimensions");
      output.size = exact.value;
    }
  }
  return output;
}

function museImage2ExtUsage(request) {
  const res = trimmed(request.resolution).toLowerCase();
  if (res === "2k" || res === "4mp") return { images: 1, resolution: "2k" };
  if (/^\d+x\d+$/.test(res)) {
    return { images: 1, resolution: parseMuseExactPixels(res).tier };
  }
  const size = trimmed(request.size).toLowerCase();
  if (/^\d+x\d+$/.test(size)) {
    const parts = size.split("x").map(Number);
    if (parts[0] * parts[1] > 2600000) {
      return { images: 1, resolution: parseMuseExactPixels(size).tier };
    }
  }
  return { images: 1, resolution: "1k" };
}

function normalizeFlux3(model, request) {
  const isKlein = model === "flux-3-image-klein-am";
  const allowed = new Set([
    "model", "prompt", "image_urls", "aspect_ratio", "size", "resolution",
    "safety_tolerance", "n", "nsfw_check",
    ...(isKlein ? ["seed", "steps", "output_format"] : ["grounding"]),
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + model + ": " + key);
  }
  const prompt = trimmed(request.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  if (request.nsfw_check !== undefined && boolean(request.nsfw_check, "nsfw_check")) {
    throw new Error("nsfw_check must be false for per-image FLUX 3 billing");
  }
  let res = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
  if (res === "768") res = "768sq";
  if (!["768sq", "1k", "1.5k", "2k", "4k"].includes(res)) {
    throw new Error("resolution must be 768sq, 1k, 1.5k, 2k, or 4k");
  }
  const ar = request.aspect_ratio === undefined ? undefined : normalizedRatio(request.aspect_ratio, flux3Ratios, "unsupported FLUX 3 aspect_ratio");
  const sz = request.size === undefined ? undefined : normalizedRatio(request.size, flux3Ratios, "unsupported FLUX 3 size");
  if (ar !== undefined && sz !== undefined && ar !== sz) throw new Error("aspect_ratio and size must match");
  const output = {
    model: model,
    prompt: prompt,
    aspect_ratio: ar !== undefined ? ar : sz !== undefined ? sz : "auto",
    resolution: res,
    n: 1,
  };
  const images = imageURLs(request.image_urls, 10);
  if (images && images.length) output.image_urls = images;
  if (request.safety_tolerance !== undefined) {
    if (!Number.isInteger(request.safety_tolerance) || request.safety_tolerance < 0 || request.safety_tolerance > 4) {
      throw new Error("safety_tolerance must be an integer between 0 and 4");
    }
    output.safety_tolerance = request.safety_tolerance;
  }
  if (!isKlein && request.grounding !== undefined) {
    output.grounding = boolean(request.grounding, "grounding");
  }
  if (isKlein) {
    if (request.seed !== undefined) {
      if (!Number.isInteger(request.seed) || request.seed < 0 || request.seed > 4294967295) {
        throw new Error("seed must be an integer between 0 and 4294967295");
      }
      output.seed = request.seed;
    }
    if (request.steps !== undefined) {
      if (!Number.isInteger(request.steps) || request.steps < 1 || request.steps > 16) {
        throw new Error("steps must be an integer between 1 and 16");
      }
      output.steps = request.steps;
    }
    if (request.output_format !== undefined) {
      let fmt = trimmed(request.output_format).toLowerCase();
      if (fmt === "jpg") fmt = "jpeg";
      if (!["jpeg", "png"].includes(fmt)) throw new Error("output_format must be jpeg or png");
      output.output_format = fmt;
    }
  }
  if (request.nsfw_check !== undefined) output.nsfw_check = false;
  return output;
}

function normalizeQwen3(model, request) {
  const allowed = new Set([
    "model", "prompt", "image_urls", "resolution", "size", "n",
    "negative_prompt", "prompt_extend", "prompt_extend_mode", "nsfw_check",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + model + ": " + key);
  }
  const prompt = trimmed(request.prompt);
  if (!prompt) throw new Error("prompt is required");
  const count = request.n === undefined ? 1 : request.n;
  if (!Number.isInteger(count) || count < 1 || count > 6) throw new Error("n must be an integer between 1 and 6");
  if (request.nsfw_check !== undefined && boolean(request.nsfw_check, "nsfw_check")) {
    throw new Error("nsfw_check must be false for per-image Qwen Image 3.0 billing");
  }
  const imgResult = validatedURLList(request.image_urls, "image_urls", 3, true, 10 * 1024 * 1024);
  const images = imgResult ? imgResult.urls : undefined;
  const resolution = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
  if (!["1k", "2k"].includes(resolution)) throw new Error("resolution must be 1k or 2k");
  let size = "1:1";
  if (request.size !== undefined) {
    const rawSize = trimmed(request.size).toLowerCase().replace("×", "x");
    const ratioNorm = /^(\d{1,2})x(\d{1,2})$/.test(rawSize) ? rawSize.replace("x", ":") : rawSize;
    if (zImageRatios.has(ratioNorm)) {
      size = ratioNorm;
    } else {
      const match = /^(\d+)x(\d+)$/.exec(rawSize);
      if (!match) throw new Error("size must be a supported Qwen Image 3.0 ratio or pixel dimensions");
      const w = Number(match[1]);
      const h = Number(match[2]);
      if (w < 512 || w > 2048 || h < 512 || h > 2048 || w / h < 1 / 8 || w / h > 8) {
        throw new Error("custom pixel size must have each edge between 512 and 2048 and aspect ratio between 1:8 and 8:1");
      }
      size = w + "x" + h;
    }
  }
  const output = { model: model, prompt: prompt, size: size, resolution: resolution, n: count };
  if (images && images.length) output.image_urls = images;
  if (request.negative_prompt !== undefined) {
    if (typeof request.negative_prompt !== "string") throw new Error("negative_prompt must be a string");
    if (request.negative_prompt.trim()) output.negative_prompt = request.negative_prompt;
  }
  const promptExtend = request.prompt_extend === undefined ? false : boolean(request.prompt_extend, "prompt_extend");
  if (request.prompt_extend !== undefined) output.prompt_extend = promptExtend;
  if (request.prompt_extend_mode !== undefined) {
    const mode = trimmed(request.prompt_extend_mode).toLowerCase();
    if (!["direct", "agent"].includes(mode)) throw new Error("prompt_extend_mode must be direct or agent");
    if (!promptExtend) throw new Error("prompt_extend_mode requires prompt_extend: true");
    if (mode === "agent" && images && images.length) throw new Error("prompt_extend_mode agent is only supported for text-to-image");
    output.prompt_extend_mode = mode;
  }
  if (request.nsfw_check !== undefined) output.nsfw_check = false;
  return output;
}

function qwen3Usage(request) {
  const match = /^(\d+)x(\d+)$/.exec(trimmed(request.size));
  const tier = match ? (Number(match[1]) * Number(match[2]) > 2250000 ? "2k" : "1k") : request.resolution;
  return { images: request.n, resolution: tier };
}

function normalizeAPIMartModelRequest(model, request) {
  if (model === nanoBanana3Official) return normalizeNanoBanana3Official(request);
  if (model === nanoBanana3Ext) return normalizeNanoBanana3Ext(request);
  if (model === seedream55Model) return normalizeSeedream55(request);
  if (model === museImage2ExtModel) return normalizeMuseImage2Ext(request);
  if (flux3Models.has(model)) return normalizeFlux3(model, request);
  if (qwen3Models.has(model)) return normalizeQwen3(model, request);
  if (model === gpt26Ext) return normalizeGPT26Ext(request);
  if (gpt26Models.has(model)) return normalizeGPT26(model, request);
  if (gpt25Models.has(model)) return normalizeGPT25(model, request);
  const banana = nanoBananaModels.get(model);
  if (banana) {
    for (const key of Object.keys(request)) {
      if (!nanoBananaFields.has(key) || (banana.credits && key === "official_fallback")) throw new Error("unsupported field for " + model + ": " + key);
    }
    const prompt = trimmed(request.prompt);
    if (!prompt) throw new Error("prompt is required");
    if ((model === "nano-banana-ext-am" || model === "nano-banana-am") && Array.from(prompt).length > 1000) throw new Error("prompt must not exceed 1000 characters");
    const count = request.n === undefined ? 1 : request.n;
    if (!Number.isInteger(count) || count < 1 || count > banana.maxImages) {
      throw new Error(banana.maxImages === 1 ? "n must be 1" : "n must be an integer between 1 and 4");
    }
    const resolution = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
    const isLite = model === "nano-banana-2-lite-am" || model === "nano-banana-2-lite-ext-am";
    const acceptedResolutions = isLite ? ["0.5k", "1k", "2k", "4k"] : banana.resolutions;
    if (!acceptedResolutions.includes(resolution)) throw new Error("unsupported Nano Banana resolution");
    const defaultSize = ["nano-banana-2-1-am", "nano-banana-2-1-ext-am"].includes(model) ? "auto" : "1:1";
    const output = {
      model: model,
      prompt: prompt,
      n: count,
      size: request.size === undefined ? defaultSize : normalizedNanoBananaRatio(request.size, model, resolution),
      resolution: isLite ? "1k" : resolution,
    };
    const images = imageURLs(request.image_urls, 14);
    if (images) output.image_urls = images;
    // Keep optional moderation/search disabled; official fallback must never
    // change the selected model's billing contract.
    for (const key of ["nsfw_check", "official_fallback", "google_search", "google_image_search"]) {
      if (request[key] === undefined) continue;
      if (boolean(request[key], key)) throw new Error(key + (banana.credits ? " must be false for Nano Banana credit billing" : " must be false for per-image Nano Banana billing"));
      output[key] = false;
    }
    return output;
  }
  if (!["seedream-5-0-lite-am", "seedream-5-0-pro-am", "z-image-turbo-am"].includes(model)) return request;
  const allowed = model === "seedream-5-0-lite-am"
    ? new Set(["model", "prompt", "size", "resolution", "n", "image_urls", "output_format", "watermark"])
    : model === "seedream-5-0-pro-am"
      ? new Set(["model", "prompt", "size", "resolution", "n", "image_urls", "output_format", "background", "layer_decomposition", "watermark"])
      : new Set(["model", "prompt", "size", "resolution", "n", "prompt_extend"]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported field for " + model + ": " + key);
  }
  const layerDecomposition = request.layer_decomposition === undefined ? false : boolean(request.layer_decomposition, "layer_decomposition");
  const prompt = trimmed(request.prompt);
  const output = { model: model };
  if (!prompt && !(model === "seedream-5-0-pro-am" && layerDecomposition)) throw new Error("prompt is required");
  if (prompt) output.prompt = prompt;
  if (model === "seedream-5-0-lite-am") {
    const images = imageURLs(request.image_urls, 14);
    const count = request.n === undefined ? 1 : request.n;
    if (!Number.isInteger(count) || count < 1 || count > 15) throw new Error("n must be an integer between 1 and 15");
    if ((images ? images.length : 0) + count > 15) throw new Error("image_urls plus n must not exceed 15");
    output.n = count;
    if (images) output.image_urls = images;
    output.size = request.size === undefined ? "1:1" : normalizedRatio(request.size, seedreamRatios, "size must be auto or a supported Seedream ratio");
    output.resolution = request.resolution === undefined ? "2k" : trimmed(request.resolution).toLowerCase();
    if (!["2k", "3k", "4k"].includes(output.resolution)) throw new Error("resolution must be one of 2k, 3k, or 4k");
    if (request.output_format !== undefined) {
      output.output_format = trimmed(request.output_format).toLowerCase();
      if (!["jpeg", "png"].includes(output.output_format)) throw new Error("output_format must be jpeg or png");
    }
    if (request.watermark !== undefined) output.watermark = boolean(request.watermark, "watermark");
    return output;
  }
  if (model === "seedream-5-0-pro-am") {
    if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
    const images = imageURLs(request.image_urls, 10);
    if (images) output.image_urls = images;
    const size = request.size === undefined ? { value: "auto", pixels: 0 } : normalizedProSize(request.size);
    output.size = size.value;
    output.resolution = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
    if (!["1k", "1.5k", "2k"].includes(output.resolution)) throw new Error("resolution must be one of 1k, 1.5k, or 2k");
    if (request.output_format !== undefined) {
      output.output_format = trimmed(request.output_format).toLowerCase();
      if (!["jpeg", "png"].includes(output.output_format)) throw new Error("output_format must be jpeg or png");
    }
    if (request.background !== undefined) {
      output.background = trimmed(request.background).toLowerCase();
      if (!["opaque", "transparent"].includes(output.background)) throw new Error("background must be opaque or transparent");
      if (output.background === "transparent" && (!images || images.length !== 1 || output.output_format !== "png")) throw new Error("transparent background requires one input image and output_format png");
    }
    if (layerDecomposition) {
      if (!images || images.length !== 1 || !["auto", "1k", "1.5k", "2k"].includes(output.size)) throw new Error("layer_decomposition requires one image and size auto, 1k, 1.5k, or 2k");
      output.layer_decomposition = true;
    }
    if (request.watermark !== undefined) output.watermark = boolean(request.watermark, "watermark");
    return output;
  }
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
  if (prompt.length > 800) throw new Error("prompt must not exceed 800 characters");
  output.size = request.size === undefined ? "1:1" : normalizedRatio(request.size, zImageRatios, "size must be a supported Z-Image-Turbo ratio");
  output.resolution = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
  if (!["1k", "2k"].includes(output.resolution)) throw new Error("resolution must be 1k or 2k");
  if (request.prompt_extend !== undefined) output.prompt_extend = boolean(request.prompt_extend, "prompt_extend");
  return output;
}

// Remote file MIME, alpha, dimensions and matching overlay/source dimensions
// remain vendor validations; do not fetch arbitrary client URLs with credentials.
function gpt26LayerURL(value, name, markup) {
  if (typeof value !== "string") throw new Error(name + " must be a PNG data URL or an image URL");
  const http = markup ? /^https:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i : /^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i;
  if (http.test(value)) return value;
  const data = /^data:image\/png;base64,([a-z0-9+/]+={0,2})$/i.exec(value);
  if (!data || data[1].length % 4 !== 0 || !data[1].startsWith("iVBORw0KGgo")) throw new Error(name + " must be a PNG data URL or " + (markup ? "HTTPS" : "HTTP(S)") + " URL");
  const padding = data[1].endsWith("==") ? 2 : data[1].endsWith("=") ? 1 : 0;
  if (markup && data[1].length / 4 * 3 - padding > 50 * 1024 * 1024) throw new Error("markup PNG must not exceed 50 MB");
  // Read only the PNG IHDR prefix; no generic binary or image framework.
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = [];
  for (let index = 0; index + 3 < Math.min(data[1].length, 36); index += 4) {
    const bits = alphabet.indexOf(data[1][index]) * 262144 + alphabet.indexOf(data[1][index + 1]) * 4096 + alphabet.indexOf(data[1][index + 2]) * 64 + alphabet.indexOf(data[1][index + 3]);
    bytes.push((bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
  }
  if (bytes.length < 24 || bytes.slice(8, 12).join(",") !== "0,0,0,13" || bytes.slice(12, 16).join(",") !== "73,72,68,82") throw new Error(name + " must contain a PNG IHDR");
  const width = bytes[16] * 16777216 + bytes[17] * 65536 + bytes[18] * 256 + bytes[19];
  const height = bytes[20] * 16777216 + bytes[21] * 65536 + bytes[22] * 256 + bytes[23];
  if (!width || !height) throw new Error(name + " PNG dimensions must be positive");
  if (markup && width * height > 16777216) throw new Error("markup PNG must not exceed 16777216 pixels");
  return value;
}

function normalizeGPT26Ext(request) {
  const aliases = ["image_urls", "image_url", "image", "images", "input_image", "input_images"];
  const ignored = ["background", "moderation", "output_compression", "seed", "negative_prompt", "style", "response_format"];
  const allowed = new Set(["model", "prompt", "version", "resolution", "size", "aspect_ratio", "n", "quality", "output_format", "complexity", "svg", ...aliases, ...ignored]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported GPT Image 2.6 Ext field: " + key);
  }
  if (!trimmed(request.prompt)) throw new Error("prompt is required");
  if (request.n !== undefined && request.n !== 1) throw new Error("n must be the integer 1");
  const output = { model: gpt26Ext, prompt: request.prompt, n: 1 };
  for (const [field, values, fallback] of [
    ["version", ["flare", "sunburst"], "flare"],
    ["resolution", ["1k", "2k", "4k"], "1k"],
    ["output_format", ["png", "jpeg", "webp", "svg", "gif"], "png"],
    ["quality", ["auto", "low", "medium", "high", "xhigh", "max"], undefined],
    ["complexity", ["low", "medium", "high"], undefined],
  ]) {
    if (request[field] === undefined && fallback === undefined) continue;
    let value = request[field] === undefined ? fallback : trimmed(request[field]).toLowerCase();
    if (field === "output_format" && value === "jpg") value = "jpeg";
    if (!values.includes(value)) throw new Error("unsupported " + field);
    output[field] = value;
  }
  const size = request.size === undefined ? undefined : trimmed(request.size).toLowerCase();
  const aspect = request.aspect_ratio === undefined ? undefined : trimmed(request.aspect_ratio).toLowerCase();
  if (size !== undefined && aspect !== undefined && size !== aspect) throw new Error("size and aspect_ratio must match");
  output.size = size === undefined ? aspect === undefined ? "auto" : aspect : size;
  if (!nanoBananaRatios.has(output.size)) throw new Error("size must be auto or a supported GPT Image 2.6 Ext ratio");
  if (output.output_format === "gif" && output.size !== "auto") throw new Error("GIF size must be auto or omitted");
  const referenceFields = aliases.filter(field => request[field] !== undefined);
  // Avoid silently choosing between competing reference lists.
  if (referenceFields.length > 1) throw new Error("use only one reference image field");
  if (referenceFields.length) {
    const value = request[referenceFields[0]];
    const images = imageURLs(typeof value === "string" && referenceFields[0] !== "image_urls" ? [value] : value, 16);
    if (images.length && ["svg", "gif"].includes(output.output_format)) throw new Error("GIF and SVG only support text-to-image generation");
    for (const image of images) {
      const url = image.trim();
      let restricted = /\.(gif|bmp)(?:[?#]|$)/i.test(url);
      if (/^data:/i.test(url)) {
        const comma = url.indexOf(",");
        const mime = /^data:image\/(png|jpeg|webp|gif|bmp|x-ms-bmp);base64$/i.exec(url.slice(0, comma));
        if (!mime || comma < 0) throw new Error("reference images must be HTTP(S) URLs or supported image Base64 Data URLs");
        const encoded = url.slice(comma + 1);
        const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
        if (encoded.length / 4 * 3 - padding > 20 * 1024 * 1024) throw new Error("each reference image must not exceed 20 MB");
        if (!encoded.length || encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new Error("invalid reference image Base64");
        restricted = ["gif", "bmp", "x-ms-bmp"].includes(mime[1].toLowerCase()) || /^R0lGOD|^Qk/.test(encoded);
      } else if (!/^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(url)) {
        throw new Error("reference images must be HTTP(S) URLs or supported image Base64 Data URLs");
      }
      if (output.resolution !== "1k" && restricted) throw new Error("2k and 4k reference images cannot be GIF or BMP");
    }
    // Remote download byte size and actual media type are checked by APIMart;
    // the plugin cannot fetch 16 arbitrary external hosts through utils.fetch.
    output.image_urls = images.map(image => image.trim());
  }
  if (request.svg !== undefined) {
    if (output.output_format !== "svg") throw new Error("svg configuration is only supported with SVG");
    const config = object(request.svg, "svg must be an object");
    if (Object.keys(config).some(key => !["model", "reasoning"].includes(key))) throw new Error("unsupported svg field");
    if (!trimmed(config.model)) throw new Error("svg.model is required when svg is provided");
    output.svg = { model: config.model.trim() };
    if (config.reasoning !== undefined) {
      const reasoning = object(config.reasoning, "svg.reasoning must be an object");
      if (Object.keys(reasoning).some(key => key !== "effort")) throw new Error("unsupported svg.reasoning field");
      output.svg.reasoning = {};
      if (reasoning.effort !== undefined) {
        const effort = trimmed(reasoning.effort).toLowerCase();
        if (!["none", "minimal", "low", "medium", "high", "xhigh", "max"].includes(effort)) throw new Error("unsupported svg.reasoning.effort");
        output.svg.reasoning.effort = effort;
      }
    }
  }
  return output;
}

function gpt26ExtUsage(request) {
  return { upstream_credits: gpt26ExtPrices[request.version][request.resolution] * 10, version: request.version, resolution: request.resolution };
}

function gpt26ExtActualCredits(data) {
  // Reuse APIMart's existing 64-credit safety ceiling, not token estimates.
  const ceiling = 64;
  const cost = data.cost;
  const credits = data.credits_cost;
  if (cost === undefined && credits === undefined) return null;
  if (cost !== undefined && (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > ceiling / 10)) return null;
  if (credits !== undefined && (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0 || credits > ceiling)) return null;
  if (cost !== undefined && credits !== undefined && Math.abs(cost * 10 - credits) > 0.00001) return null;
  return cost === undefined ? credits : cost * 10;
}

function normalizeGPT26(model, request) {
  const allowed = new Set(["model", "prompt", "size", "resolution", "n", "image_urls", "quality", "output_format", "output_compression", "background", "moderation", "mask_url", "markup_url", "markup", "complexity", "safety_identifier", "frame_count", "frame_duration_ms", "svg"]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported GPT Image 2.6 field: " + key);
  }
  if (typeof request.prompt !== "string" || !request.prompt.trim() || Array.from(request.prompt).length > 32000) throw new Error("prompt must contain 1 to 32000 characters");
  const n = request.n === undefined ? 1 : request.n;
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error("n must be an integer between 1 and 4");
  const output = { model, prompt: request.prompt, n };
  for (const [field, values, fallback] of [
    ["resolution", ["1k", "2k", "4k"], "1k"],
    ["quality", ["auto", "low", "medium", "high", "xhigh", "max"], "auto"],
    ["output_format", ["png", "jpeg", "webp", "gif", "svg"], "png"],
    ["moderation", ["auto", "low"], "low"],
    ["background", ["transparent", "opaque", "auto"], undefined],
    ["complexity", ["low", "medium", "high"], undefined],
  ]) {
    const value = request[field] === undefined ? fallback : request[field];
    if (value === undefined) continue;
    if (!values.includes(value)) throw new Error("unsupported " + field);
    output[field] = value;
  }
  const gif = output.output_format === "gif";
  const svg = output.output_format === "svg";
  if (gif || svg) {
    if (["image_urls", "mask_url", "markup_url", "markup"].some(field => request[field] !== undefined)) throw new Error("GIF and SVG only support text-to-image generation");
  }
  if (!gif && (request.frame_count !== undefined || request.frame_duration_ms !== undefined)) throw new Error("frame_count and frame_duration_ms are only supported with GIF");
  if (!svg && request.svg !== undefined) throw new Error("svg configuration is only supported with SVG");
  if (svg) {
    if (n !== 1) throw new Error("SVG requires n=1");
    const config = object(request.svg, "SVG requires svg.model");
    if (Object.keys(config).some(key => !["model", "reasoning"].includes(key))) throw new Error("unsupported svg field");
    if (typeof config.model !== "string" || !config.model.trim()) throw new Error("SVG requires svg.model");
    output.svg = { model: config.model };
    if (config.reasoning !== undefined) {
      const reasoning = object(config.reasoning, "svg.reasoning must be an object");
      if (Object.keys(reasoning).some(key => key !== "effort")) throw new Error("unsupported svg.reasoning field");
      output.svg.reasoning = {};
      if (reasoning.effort !== undefined) {
        if (!["none", "minimal", "low", "medium", "high", "xhigh", "max"].includes(reasoning.effort)) throw new Error("unsupported svg.reasoning.effort");
        output.svg.reasoning.effort = reasoning.effort;
      }
    }
  }
  if (gif) {
    const frames = request.frame_count === undefined ? 9 : request.frame_count;
    if (!Number.isInteger(frames) || frames < 2 || frames > 16) throw new Error("frame_count must be an integer from 2 to 16");
    const duration = request.frame_duration_ms === undefined ? 200 : request.frame_duration_ms;
    if (!Number.isSafeInteger(duration) || duration < 20) throw new Error("frame_duration_ms must be a safe integer of at least 20 milliseconds");
    output.frame_count = frames;
    // The provider rounds to 10ms. Keep the supplied integer so wire semantics
    // do not depend on an undocumented local rounding direction.
    output.frame_duration_ms = duration;
    const size = request.size === undefined ? "auto" : request.size;
    const match = typeof size === "string" && /^(\d{1,4})x(\d{1,4})$/.exec(size);
    if (size !== "auto" && !match) throw new Error("GIF size must be auto or frame pixel dimensions");
    const width = match ? Number(match[1]) : 512;
    const height = match ? Number(match[2]) : 512;
    if (!width || !height || width % 16 || height % 16) throw new Error("GIF frame dimensions must be positive multiples of 16");
    gpt26GIFSheet(width, height, frames);
    if (request.size !== undefined) output.size = size;
  } else if (request.size !== undefined) {
    const size = request.size;
    if (typeof size !== "string") throw new Error("unsupported GPT Image 2.6 size");
    if (!gptImage2Sizes.has(size)) {
      const match = /^(\d{1,4})x(\d{1,4})$/.exec(size);
      if (!match) throw new Error("unsupported GPT Image 2.6 size");
      const width = Number(match[1]), height = Number(match[2]), pixels = width * height;
      if (width % 16 || height % 16 || Math.max(width, height) > 3840 || pixels < 655360 || pixels > 8294400 || Math.max(width, height) > Math.min(width, height) * 3) throw new Error("pixel dimensions must be multiples of 16, at most 3840 per edge, 655360 to 8294400 pixels, and at most 3:1");
    }
    output.size = size;
  }
  if (output.background === "transparent" && !["png", "webp"].includes(output.output_format)) throw new Error("transparent background requires png or webp");
  if (request.output_compression !== undefined) {
    if (!Number.isInteger(request.output_compression) || request.output_compression < 0 || request.output_compression > 100) throw new Error("output_compression must be an integer from 0 to 100");
    if (!["jpeg", "webp"].includes(output.output_format)) throw new Error("output_compression is only supported with jpeg or webp");
    output.output_compression = request.output_compression;
  }
  const images = imageURLs(request.image_urls, 16);
  if (images) {
    if (images.some(url => !/^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(url))) throw new Error("reference images must be public HTTP(S) URLs");
    output.image_urls = images;
  }
  if (request.mask_url !== undefined) {
    if (!images || !images.length) throw new Error("mask_url requires image_urls");
    output.mask_url = gpt26LayerURL(request.mask_url, "mask_url", false);
  }
  if (request.markup_url !== undefined || request.markup !== undefined) {
    if (!images || !images.length) throw new Error("markup requires image_urls");
    if (request.mask_url !== undefined) throw new Error("markup cannot be combined with mask_url");
    if (request.markup_url !== undefined && request.markup !== undefined) throw new Error("use only one of markup_url or markup");
    let markup = request.markup_url === undefined ? request.markup : request.markup_url;
    if (request.markup !== undefined && typeof markup !== "string") {
      object(markup, "markup must be a string or an image_url object");
      if (Object.keys(markup).length !== 1 || typeof markup.image_url !== "string") throw new Error("markup must contain only image_url; file_id is unsupported");
      markup = markup.image_url;
    }
    output.markup_url = gpt26LayerURL(markup, "markup", true);
  }
  if (request.safety_identifier !== undefined) {
    if (typeof request.safety_identifier !== "string" || Array.from(request.safety_identifier).length > 128) throw new Error("safety_identifier must be a string of at most 128 characters");
    output.safety_identifier = request.safety_identifier;
  }
  return output;
}

// APIMart arranges each GIF into one billable sheet, rotating the layout to
// approach a square. Reuse this for validation and the output-token estimate.
function gpt26GIFSheet(frameWidth, frameHeight, frames) {
  let columns = frames <= 8 ? 4 : frames === 9 ? 3 : 4;
  let rows = frames <= 8 ? 2 : frames === 9 ? 3 : frames <= 12 ? 3 : 4;
  const normalAspect = frameWidth * columns / (frameHeight * rows);
  const transposedAspect = frameWidth * rows / (frameHeight * columns);
  if (Math.abs(Math.log(transposedAspect)) < Math.abs(Math.log(normalAspect))) [columns, rows] = [rows, columns];
  const width = frameWidth * columns, height = frameHeight * rows;
  if (Math.max(width, height) > 3840 || width * height > 8294400 || Math.max(width, height) > Math.min(width, height) * 3) throw new Error("no supported sheet fits GIF frames at the requested size");
  return { width, height };
}

function gpt26Usage(request) {
  const quality = request.quality === "auto" ? "max" : request.quality;
  let width, height;
  if (request.output_format === "gif") {
    const [frameWidth, frameHeight] = (request.size && request.size !== "auto" ? request.size : "512x512").split("x").map(Number);
    ({ width, height } = gpt26GIFSheet(frameWidth, frameHeight, request.frame_count));
  } else if (request.size && request.size.includes("x")) {
    [width, height] = request.size.split("x").map(Number);
  } else {
    // Follow the vendor playground's 1:1 reference for automatic/unknown first
    // image dimensions, without changing omitted size into explicit auto on wire.
    const ratio = request.size && request.size !== "auto" ? request.size : "1:1";
    const [first, second] = ratio.split(":").map(Number);
    const landscape = Math.max(first, second) + ":" + Math.min(first, second);
    // Only the pixel mapping is shared with 2.5; never use its token counts.
    const pixels = gpt25OutputSpecs[request.resolution][landscape].pixels;
    [width, height] = pixels.split("x").map(Number);
  }
  // OpenAI's GPT Image 2.6 output calculator uses this quality grid and rounds
  // the short grid edge to nearest, ties to even. APIMart rounds the final
  // low/medium factor upward (OpenAI's display rounds to nearest). This version
  // matches all 225 vendor catalog values and its nine extra GIF pixel examples.
  // Source: developers.openai.com/api/docs/guides/image-generation#calculating-costs
  // Snapshot: GptImageTokenCalculator.react.DcSj7WaD.js, 2026-11-05.
  const longGrid = { low: 16, medium: 24, high: 48, xhigh: 64, max: 96 }[quality];
  const shortExact = longGrid / (Math.max(width, height) / Math.min(width, height));
  const shortFloor = Math.floor(shortExact);
  const shortGrid = shortExact - shortFloor === 0.5 ? shortFloor + shortFloor % 2 : Math.round(shortExact);
  const baseOutput = Math.ceil(longGrid * shortGrid * (2000000 + width * height) / 4000000);
  const outputTokens = Math.ceil(baseOutput * (quality === "low" ? 4.2 : quality === "medium" ? 3.3 : 1));
  let textTokens = 0;
  for (const character of request.prompt) {
    const point = character.codePointAt(0);
    textTokens += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  // Keep the existing 2.5 reference-input estimate, not a claimed 2.6 token cap.
  // Markup has no separate image fee; internal extra text is not measured here.
  const imageTokens = (request.image_urls || []).length * 16384;
  // Approved reference reservation: SVG includes the raster reference and prompt
  // only. Authoring text is unestimated, not free; completion replaces the whole
  // fact with the vendor's task cost, without adding svg_usage a second time.
  return { upstream_credits: (request.n * outputTokens * 240 + textTokens * 40 + imageTokens * 64) / 1000000 };
}

function gpt26ActualCredits(data) {
  // Local sanity ceiling from the largest supported reservation envelope:
  // 4M image output + 1M text input + 1M image input at the catalog rates.
  // It is not a price promise; actual costs can exceed a reference estimate.
  const ceiling = (4 * gpt26TokenLimit * 240 + gpt26TokenLimit * 40 + gpt26TokenLimit * 64) / 10000000;
  if (typeof data.cost !== "number" || !Number.isFinite(data.cost) || data.cost < 0 || data.cost > ceiling) return null;
  if (data.credits_cost !== undefined && (typeof data.credits_cost !== "number" || !Number.isFinite(data.credits_cost) || data.credits_cost < 0 || Math.abs(data.credits_cost - data.cost * 10) > 0.00001)) return null;
  return data.cost * 10;
}

function gpt26DeliveredCount(ctx, data) {
  const requested = ctx.model === gpt26Ext ? 1 : ctx.state && ctx.state.gpt26_requested_images;
  if (!Number.isInteger(requested) || requested < 1 || requested > 4) return null;
  const images = data.result && data.result.images;
  if (!Array.isArray(images) || !images.length) return null;
  const urls = new Set();
  for (const image of images) {
    if (!image || !Array.isArray(image.url) || !image.url.length) return null;
    for (const url of image.url) {
      if (typeof url !== "string" || !/^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(url)) return null;
      urls.add(url);
    }
  }
  return urls.size > 0 && urls.size <= requested ? urls.size : null;
}

function normalizeGPT25(model, request) {
  const ext = model === gpt25Ext;
  const allowed = new Set(["model", "prompt", "size", "resolution", "n", "image_urls", ...(ext ? ["version"] : ["quality", "output_format", "output_compression", "background", "moderation"])]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) throw new Error("unsupported GPT Image 2.5 field: " + key);
  }
  const prompt = trimmed(request.prompt);
  // Bound estimation and request size independently of upstream validation.
  if (!prompt || prompt.length > 64000) throw new Error("prompt must contain 1 to 64000 characters");
  const n = request.n === undefined ? 1 : request.n;
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error("n must be an integer between 1 and 4");
  const resolution = request.resolution === undefined ? "1k" : trimmed(request.resolution).toLowerCase();
  if (!["1k", "2k", "4k"].includes(resolution)) throw new Error("resolution must be 1k, 2k, or 4k");
  const size = request.size === undefined ? "auto" : trimmed(request.size).toLowerCase();
  if (ext ? !nanoBananaRatios.has(size) : !gptImage2Sizes.has(size)) {
    const match = !ext && /^(\d{1,4})x(\d{1,4})$/.exec(size);
    if (!match) throw new Error("unsupported GPT Image 2.5 size");
    const width = Number(match[1]), height = Number(match[2]);
    const pixels = width * height;
    if (width % 16 || height % 16 || Math.max(width, height) > 3840 || pixels < 655360 || pixels > 8294400 || Math.max(width, height) > Math.min(width, height) * 3) {
      throw new Error("pixel dimensions must be multiples of 16, at most 3840 per edge, 655360 to 8294400 pixels, and at most 3:1");
    }
  }
  const output = { model, prompt, size, resolution, n };
  const images = imageURLs(request.image_urls, 16);
  if (images) {
    for (const url of images) {
      const http = /^https?:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(url);
      const data = ext && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+={0,2}$/i.test(url);
      if (!http && !data) throw new Error(ext ? "reference images must be HTTP(S) or image data URLs" : "reference images must be public HTTP(S) URLs");
    }
    output.image_urls = images;
  }
  if (ext) {
    output.version = request.version === undefined ? "flare" : trimmed(request.version).toLowerCase();
    if (!["flare", "sunburst"].includes(output.version)) throw new Error("version must be flare or sunburst");
    return output;
  }
  for (const [field, values, fallback] of [
    ["quality", ["auto", "low", "medium", "high", "xhigh", "max"], "auto"],
    ["output_format", ["png", "jpeg", "webp"], "png"],
    ["moderation", ["auto", "low"], "low"],
    ["background", ["transparent", "opaque", "auto"], undefined],
  ]) {
    const value = request[field] === undefined ? fallback : trimmed(request[field]).toLowerCase();
    if (value === undefined) continue;
    if (!values.includes(value)) throw new Error("unsupported " + field);
    output[field] = value;
  }
  if (output.background === "transparent" && output.output_format === "jpeg") throw new Error("transparent background requires png or webp");
  if (request.output_compression !== undefined) {
    if (!Number.isInteger(request.output_compression) || request.output_compression < 0 || request.output_compression > 100) throw new Error("output_compression must be an integer from 0 to 100");
    output.output_compression = request.output_compression;
  }
  return output;
}

function gpt25Usage(model, request) {
  if (model === gpt25Ext) return { images: request.n, resolution: request.resolution.toLowerCase(), version: request.version };
  // Estimate auto at high without changing the upstream quality. This is an
  // expected-use reservation, not a maximum charge: completion replaces it
  // with validated actual cost, including a supplemental charge when higher.
  const quality = request.quality === "auto" ? "high" : request.quality;
  let spec = gpt25OutputSpecs[request.resolution]["1:1"];
  if (request.size.includes(":")) {
    const [width, height] = request.size.split(":").map(Number);
    const ratio = Math.max(width, height) + ":" + Math.min(width, height);
    spec = gpt25OutputSpecs[request.resolution][ratio];
  } else if (request.size !== "auto") {
    const [width, height] = request.size.split("x").map(Number);
    const pixels = Math.max(width, height) + "x" + Math.min(width, height);
    spec = Object.values(gpt25OutputSpecs).flatMap(Object.values).find(value => value.pixels === pixels)
      || gpt25OutputSpecs["4k"]["1:1"];
  }
  const tokens = spec.tokens[["low", "medium", "high", "xhigh", "max"].indexOf(quality)];
  // UTF-8 bytes bound prompt tokens more closely than four tokens per UTF-16
  // code unit. Reference dimensions are unavailable, so keep their reservation.
  let promptTokens = 0;
  for (const character of request.prompt) {
    const point = character.codePointAt(0);
    promptTokens += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  // Credits per million tokens: output 240, text input 40, image input 64.
  const credits = (request.n * tokens * 240 + promptTokens * 40 + (request.image_urls || []).length * 16384 * 64) / 1000000;
  return { upstream_credits: credits };
}

function gpt25ActualCredits(data) {
  // The explicit customer contract is validated upstream USD, without applying
  // the published 20% discount a second time. Never coerce null/strings to zero.
  if (typeof data.cost !== "number" || !Number.isFinite(data.cost) || data.cost < 0 || data.cost > 100) return null;
  if (data.credits_cost !== undefined && (typeof data.credits_cost !== "number" || !Number.isFinite(data.credits_cost) || data.credits_cost < 0 || Math.abs(data.credits_cost - data.cost * 10) > 0.00001)) return null;
  return data.cost * 10;
}

function gpt25DeliveredCount(ctx, data) {
  const requested = ctx.state && ctx.state.billing_usage && ctx.state.billing_usage.images;
  if (!Number.isInteger(requested) || requested < 1 || requested > 4) return null;
  const images = data.result && data.result.images;
  if (!Array.isArray(images)) return null;
  const urls = new Set();
  for (const image of images) {
    if (!image || !Array.isArray(image.url) || image.url.length === 0) return null;
    for (const url of image.url) {
      if (typeof url !== "string" || !/^https?:\/\/[^\s]+$/i.test(url)) return null;
      urls.add(url);
    }
  }
  return urls.size > 0 && urls.size <= requested ? urls.size : null;
}

function proStandardTier(request) {
  const size = normalizedProSize(request.size);
  if (size.pixels) return size.pixels > 2601124 ? "2k" : "1k";
  if (size.value === "2k" || request.resolution === "2k") return "2k";
  if (size.value === "1.5k" || request.resolution === "1.5k") return "1.5k";
  return "1k";
}
function proUsage(resolution, standardImages, layerImages, referenceImages) {
  return {
    resolution: resolution,
    standard_images: standardImages,
    layer_images: layerImages,
    reference_images: referenceImages,
  };
}

function apimartUsage(request, model) {
  if (model === nanoBanana3Official) return nanoBanana3OfficialUsage(request);
  if (model === nanoBanana3Ext) return nanoBanana3ExtUsage(request);
  if (model === seedream55Model) return seedream55Usage(request);
  if (model === museImage2ExtModel) return museImage2ExtUsage(request);
  if (flux3Models.has(model)) return { images: 1, resolution: request.resolution };
  if (qwen3Models.has(model)) return qwen3Usage(request);
  const banana = nanoBananaModels.get(model);
  if (banana) {
    if (banana.credits) return { upstream_credits: banana.credits[request.resolution] * request.n };
    return { images: request.n, resolution: request.resolution };
  }
  if (model === "seedream-5-0-lite-am") return { images: request.n, resolution: request.resolution, input_images: inputImageCount(request) };
  if (model === "seedream-5-0-pro-am") {
    if (request.layer_decomposition === true) {
      const size = normalizedProSize(request.size);
      const billingResolution = size.value === "auto" ? "2k" : size.value;
      return proUsage(billingResolution, 0, 17, 1);
    }
    return proUsage(proStandardTier(request), 1, 0, inputImageCount(request));
  }
  if (model === "z-image-turbo-am") return { images: 1, resolution: request.resolution, prompt_extend: request.prompt_extend === true };
  return null;
}

function proCompletionData(body) {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  return value.data && typeof value.data === "object" && !Array.isArray(value.data) ? value.data : value;
}

function storedProUsage(ctx) {
  const state = ctx && ctx.state && typeof ctx.state === "object" && !Array.isArray(ctx.state) ? ctx.state : {};
  const usage = state.billing_usage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return null;
  if (!["1k", "1.5k", "2k"].includes(usage.resolution)) return null;
  if (![0, 1].includes(usage.standard_images) || !Number.isInteger(usage.layer_images) || usage.layer_images < 0 || usage.layer_images > 17 || !Number.isInteger(usage.reference_images) || usage.reference_images < 0 || usage.reference_images > 10) return null;
  return usage;
}

function proCompletedUsage(ctx, body) {
  const data = proCompletionData(body);
  const status = trimmed(data.status).toLowerCase();
  let submission = storedProUsage(ctx);
  if (!submission && ctx && ctx.requestBody) {
    const request = normalizeAPIMartModelRequest("seedream-5-0-pro-am", ctx.requestBody);
    submission = apimartUsage(request, "seedream-5-0-pro-am");
  }
  if (!submission) return null;
  if (["failed", "cancelled", "canceled"].includes(status)) return proUsage(submission.resolution, 0, 0, 0);
  if (!["completed", "success"].includes(status)) return null;
  if (submission.standard_images > 0) return submission;
  const result = data.result;
  if (!result || typeof result !== "object" || Array.isArray(result)) return null;
  const urls = new Set();
  for (const collectionName of ["images", "layers"]) {
    const collection = result[collectionName];
    if (collection === undefined) continue;
    if (!Array.isArray(collection)) return null;
    for (const item of collection) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      const values = Array.isArray(item.url) ? item.url : Array.isArray(item.urls) ? item.urls : typeof item.url === "string" ? [item.url] : typeof item.urls === "string" ? [item.urls] : null;
      if (!values) return null;
      for (const value of values) {
        const url = trimmed(value);
        if (!url) return null;
        urls.add(url);
        if (urls.size > 17) return null;
      }
    }
  }
  return proUsage(submission.resolution, 0, urls.size, submission.reference_images);
}

function perImageCompletedUsage(ctx, model, body, maxImages) {
  const data = proCompletionData(body);
  const status = trimmed(data.status).toLowerCase();
  let submission = ctx && ctx.state && ctx.state.billing_usage;
  if (!submission && ctx && ctx.requestBody) {
    submission = apimartUsage(normalizeAPIMartModelRequest(model, ctx.requestBody), model);
  }
  if (!submission || !Number.isInteger(submission.images) || submission.images < 1 || !trimmed(submission.resolution)) return null;
  if (["failed", "failure", "cancelled", "canceled"].includes(status)) {
    return { images: 0, resolution: submission.resolution };
  }
  if (!["completed", "success"].includes(status)) return null;
  const images = data.result && data.result.images;
  if (!Array.isArray(images)) return null;
  const urls = new Set();
  for (const image of images) {
    if (!image || typeof image !== "object" || Array.isArray(image)) return null;
    const values = Array.isArray(image.url) ? image.url : typeof image.url === "string" ? [image.url] : null;
    if (!values || !values.length) return null;
    for (const value of values) {
      const url = trimmed(value);
      if (!isHttpURL(url)) return null;
      urls.add(url);
    }
  }
  const cap = maxImages !== undefined ? maxImages : submission.images;
  if (!urls.size || urls.size > cap) return null;
  return { images: urls.size, resolution: submission.resolution };
}

function nanoBananaOfficialActualCredits(data) {
  if (data.credits_cost !== undefined) {
    const credits = data.credits_cost;
    if (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0 || credits > 64) return null;
    return credits;
  }
  const cost = data.cost;
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > 6.4) return null;
  return cost * 10;
}

function nanoBanana3OfficialCompletedUsage(body) {
  const data = proCompletionData(body);
  const status = trimmed(data.status).toLowerCase();
  if (body && body.code !== undefined && body.code !== 200) return null;
  if (["failed", "failure", "cancelled", "canceled"].includes(status)) return { upstream_credits: 0 };
  if (!["completed", "success"].includes(status)) return null;
  const credits = nanoBananaOfficialActualCredits(data);
  return credits === null ? null : { upstream_credits: credits };
}

function nanoBanana3ExtCompletedUsage(ctx, body) {
  const mode = (ctx && ctx.state && ctx.state.nb3_ext_mode) || (ctx && ctx.requestBody ? nanoBanana3ExtMode(normalizeNanoBanana3Ext(ctx.requestBody)) : "standard");
  if (mode === "svg") {
    const data = proCompletionData(body);
    const status = trimmed(data.status).toLowerCase();
    let submission = ctx && ctx.state && ctx.state.billing_usage;
    if (!submission && ctx && ctx.requestBody) submission = nanoBanana3ExtUsage(normalizeNanoBanana3Ext(ctx.requestBody));
    if (!submission) return null;
    if (["failed", "failure", "cancelled", "canceled"].includes(status)) return { images: 0, resolution: submission.resolution };
    if (!["completed", "success"].includes(status)) return null;
    const images = data.result && data.result.images;
    if (!Array.isArray(images) || !images.length) return null;
    const first = images[0];
    const hasBoth = first && ((trimmed(first.svg_url) && trimmed(first.preview_url)) || (Array.isArray(first.url) && first.url.length >= 2));
    return hasBoth ? { images: 2, resolution: submission.resolution } : null;
  }
  return perImageCompletedUsage(ctx, nanoBanana3Ext, body, mode === "layer" ? 16 : undefined);
}

function nanoBananaCompletedUsage(ctx, model, body) {
  const config = nanoBananaModels.get(model);
  const data = proCompletionData(body);
  const status = trimmed(data.status).toLowerCase();
  if (config.credits) {
    if (body && body.code !== undefined && body.code !== 200) return null;
    if (["failed", "failure", "cancelled", "canceled"].includes(status)) return { upstream_credits: 0 };
    if (!["completed", "success"].includes(status)) return null;
    // The user-selected contract is actual task cost, not reconstructed tokens.
    // Reuse the existing APIMart official-credit safety ceiling (64 credits).
    // Missing/malformed values must not coerce to zero or refund the reservation.
    const credits = nanoBananaOfficialActualCredits(data);
    return credits === null ? null : { upstream_credits: credits };
  }
  let submission = ctx.state && ctx.state.billing_usage;
  if (!submission || !Number.isInteger(submission.images) || submission.images < 1 || submission.images > config.maxImages || !config.resolutions.includes(submission.resolution)) {
    submission = ctx.requestBody ? apimartUsage(normalizeAPIMartModelRequest(model, ctx.requestBody), model) : null;
  }
  if (!submission) return null;
  if (["failed", "failure", "cancelled", "canceled"].includes(status)) return { images: 0, resolution: submission.resolution };
  if (!["completed", "success"].includes(status)) return null;
  const images = data.result && data.result.images;
  if (!Array.isArray(images)) return null;
  const urls = new Set();
  for (const image of images) {
    if (!image || typeof image !== "object" || Array.isArray(image)) return null;
    const values = Array.isArray(image.url) ? image.url : typeof image.url === "string" ? [image.url] : null;
    if (!values || values.length === 0) return null;
    for (const value of values) {
      const url = trimmed(value);
      if (!/^https?:\/\/[^/\s]+(?:[/?#][^\s]*)?$/i.test(url)) return null;
      urls.add(url);
      if (urls.size > submission.images) return null;
    }
  }
  return { images: urls.size, resolution: submission.resolution };
}

function imageTaskData(task) {
  const snapshot = task && task.data;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return {};
  const response = snapshot.response && typeof snapshot.response === "object" && !Array.isArray(snapshot.response) ? snapshot.response : snapshot;
  if (response.data && typeof response.data === "object" && !Array.isArray(response.data)) return response.data;
  // Ext also documents task objects without the code/data envelope.
  return response.status !== undefined && response.result !== undefined ? response : {};
}

function publicStatus(status) {
  const mapped = {
    SUBMITTED: "submitted",
    QUEUED: "submitted",
    IN_PROGRESS: "processing",
    SUCCESS: "completed",
    FAILURE: "failed",
  };
  return mapped[String(status || "").toUpperCase()] || "submitted";
}

function failureReason(data, fallback) {
  const error = data && data.error;
  if (error && typeof error === "object" && trimmed(error.message)) return publicMessage(error.message);
  return publicMessage(fallback);
}

function publicMessage(value) {
  return trimmed(value).replace(/\b(?:APIMart|APIB)\b/gi, "AM");
}

function progressValue(value) {
  const number = Number(String(value === undefined || value === null ? "" : value).replace("%", ""));
  return Number.isFinite(number) && number >= 0 && number <= 100 ? number : undefined;
}

function providerImageURLs(task) {
  const result = imageTaskData(task).result;
  const images = result && Array.isArray(result.images) ? result.images : [];
  const urls = [];
  for (const image of images) {
    if (!image || typeof image !== "object") continue;
    const rawURLs = Array.isArray(image.url) ? image.url : (typeof image.url === "string" ? [image.url] : []);
    for (const url of rawURLs) {
      if (trimmed(url)) urls.push(trimmed(url));
    }
  }
  return urls;
}

function artifactKey(index, url) {
  return "image-" + index + "-" + utils.hmacSHA256(url, "new-api:apimart:artifact-key");
}

export function buildSubmitRequest(ctx) {
  const request = object(ctx.requestBody, "image generation request is required");
  const publicModel = trimmed(ctx.model || request.model);
  const banana = nanoBananaModels.get(publicModel);
  const upstreamModel = trimmed(ctx.upstreamModel);
  let model;
  if (publicModel === nanoBanana3Official) {
    model = !upstreamModel || upstreamModel === publicModel ? "gemini-nano-banana-3" : upstreamModel;
    if (model !== "gemini-nano-banana-3") throw new Error("upstream model must match the Nano Banana 3 official alias");
  } else if (publicModel === nanoBanana3Ext) {
    model = !upstreamModel || upstreamModel === publicModel ? "gemini-nano-banana-3-ext" : upstreamModel;
    if (!["gemini-nano-banana-3-ext", "nano-banana-3-ext"].includes(model)) throw new Error("upstream model must match the Nano Banana 3 Ext alias");
  } else if (publicModel === seedream55Model) {
    model = !upstreamModel || upstreamModel === publicModel ? "seedream-5-5" : upstreamModel;
    if (model !== "seedream-5-5") throw new Error("upstream model must match the Seedream 5.5 alias");
  } else if (publicModel === museImage2ExtModel) {
    model = !upstreamModel || upstreamModel === publicModel ? "muse-image-2-ext" : upstreamModel;
    if (!["muse-image-2-ext", "muse-image-ext"].includes(model)) throw new Error("upstream model must match the Muse Image 2.0 Ext alias");
  } else if (flux3Models.has(publicModel)) {
    model = !upstreamModel || upstreamModel === publicModel ? flux3Models.get(publicModel) : upstreamModel;
    if (model !== flux3Models.get(publicModel)) throw new Error("upstream model must match the FLUX 3 alias");
  } else if (qwen3Models.has(publicModel)) {
    model = !upstreamModel || upstreamModel === publicModel ? qwen3Models.get(publicModel) : upstreamModel;
    if (model !== qwen3Models.get(publicModel)) throw new Error("upstream model must match the Qwen Image 3.0 alias");
  } else {
    model = publicModel === gpt26Ext && (!upstreamModel || upstreamModel === publicModel) ? "gpt-image-2.6-ext" : gpt26Models.has(publicModel) && (!upstreamModel || upstreamModel === publicModel) ? gpt26Models.get(publicModel) : gpt25Models.has(publicModel) && (!upstreamModel || upstreamModel === publicModel) ? gpt25Models.get(publicModel) : banana && (!upstreamModel || upstreamModel === publicModel) ? banana.upstream : upstreamModel || publicModel;
    if (publicModel === gpt26Ext && model !== "gpt-image-2.6-ext") throw new Error("upstream model must match the GPT Image 2.6 Ext alias");
    if (gpt26Models.has(publicModel) && model !== gpt26Models.get(publicModel)) throw new Error("upstream model must match the GPT Image 2.6 alias");
    if (gpt25Models.has(publicModel) && model !== gpt25Models.get(publicModel)) throw new Error("upstream model must match the GPT Image 2.5 alias");
    if (banana && ![banana.upstream, publicModel.slice(0, -3)].includes(model)) {
      throw new Error("upstream model must match the Nano Banana " + (banana.credits ? "credit" : "ext") + " alias");
    }
  }
  if (!isDeclaredModel(publicModel)) throw new Error("unsupported AM image model");
  const body = Object.assign({}, normalizeAPIMartModelRequest(publicModel, request), { model: model });
  // Keep canonical request and usage tiers lowercase; only the vendor wire format uses uppercase.
  if (publicModel === gpt25Ext || publicModel === nanoBanana3Official || publicModel === nanoBanana3Ext || qwen3Models.has(publicModel)) {
    if (typeof body.resolution === "string") body.resolution = body.resolution.toUpperCase();
  } else if (publicModel === seedream55Model) {
    if (typeof body.size === "string" && ["1k", "1.5k", "2k"].includes(body.size)) body.size = body.size.toUpperCase();
    if (typeof body.resolution === "string" && ["1k", "1.5k", "2k"].includes(body.resolution)) body.resolution = body.resolution.toUpperCase();
  } else if (publicModel === museImage2ExtModel) {
    if (body.resolution === "1k" || body.resolution === "2k") body.resolution = body.resolution.toUpperCase();
  }
  return {
    url: ctx.baseUrl + "/v1/images/generations",
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: "Bearer " + ctx.apiKey,
    },
    body: body,
    action: "image_generation",
  };
}

export function parseSubmitResponse(ctx, response) {
  const body = object(response && response.body, "invalid AM submit response");
  if ((gpt26Models.has(ctx.model) || ctx.model === gpt26Ext) && (![200, 202].includes(Number(body.code)) || !(Array.isArray(body.data) && body.data[0] && trimmed(body.data[0].task_id)))) {
    return { taskId: "am-" + (ctx.publicTaskId || utils.uuid()), taskData: {}, immediate: { status: "FAILURE", reason: failureReason(body, publicMessage(body.message) || "AM image task submission failed or is missing task_id") } };
  }
  if (![200, 202].includes(Number(body.code))) throw new Error(publicMessage(body.message) || "AM image task submission failed");
  const entries = Array.isArray(body.data) ? body.data : [];
  const submitted = entries[0] && typeof entries[0] === "object" ? entries[0] : body.data && typeof body.data === "object" ? body.data : {};
  const taskId = trimmed(submitted.task_id || submitted.id);
  if (!taskId) throw new Error("AM submit response is missing task_id");
  const request = ctx && ctx.requestBody && typeof ctx.requestBody === "object" ? ctx.requestBody : {};
  const publicModel = trimmed(ctx && ctx.model || request.model);
  const normalized = isNewV14Model(publicModel) || publicModel === gpt26Ext || gpt26Models.has(publicModel) || publicModel === "seedream-5-0-pro-am" || nanoBananaModels.has(publicModel) || gpt25Models.has(publicModel) ? normalizeAPIMartModelRequest(publicModel, request) : null;
  const billingUsage = normalized ? publicModel === gpt26Ext ? gpt26ExtUsage(normalized) : gpt26Models.has(publicModel) ? gpt26Usage(normalized) : gpt25Models.has(publicModel) ? gpt25Usage(publicModel, normalized) : apimartUsage(normalized, publicModel) : null;
  if (gpt26Models.has(publicModel) || publicModel === gpt26Ext) return { taskId, taskData: body, state: { billing_usage: billingUsage, gpt26_requested_images: normalized.n } };
  if (publicModel === nanoBanana3Ext) return { taskId, taskData: body, state: { billing_usage: billingUsage, nb3_ext_mode: nanoBanana3ExtMode(normalized) } };
  return billingUsage
    ? { taskId: taskId, taskData: body, state: { billing_usage: billingUsage } }
    : { taskId: taskId, taskData: body };
}

export function extractUsage(ctx) {
  if (ctx.usagePurpose === "billing_ratios") return null;
  const request = ctx.requestBody || {};
  const publicModel = trimmed(ctx.model || request.model);
  const normalized = normalizeAPIMartModelRequest(publicModel, request);
  if (publicModel === gpt26Ext) return gpt26ExtUsage(normalized);
  if (gpt26Models.has(publicModel)) return gpt26Usage(normalized);
  if (gpt25Models.has(publicModel)) return gpt25Usage(publicModel, normalized);
  const taskUsage = apimartUsage(normalized, publicModel);
  if (taskUsage) return taskUsage;
  if (isOfficialGPTImage2(ctx.upstreamModel || ctx.model || request.model)) {
    return { upstream_credits: estimateOfficialCredits(request) };
  }
  return {
    // APIMart GPT-Image-2 only supports one result per task. Keep the
    // pre-consume fact independent from any bypassed passthrough value.
    images: 1,
    resolution: billingResolution(request.resolution),
    input_images: inputImageCount(request),
  };
}

export function extractUsageOnComplete(ctx, _taskResult, body) {
  const publicModel = trimmed(ctx.model || (ctx.requestBody || {}).model);
  if (gpt26Models.has(publicModel) || publicModel === gpt26Ext) {
    if (body && body.code !== undefined && body.code !== 200) return null;
    const data = publicModel === gpt26Ext && body && body.data === undefined ? body : body && body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const status = trimmed(data.status).toLowerCase();
    if (["failed", "failure", "cancelled", "canceled"].includes(status)) return { upstream_credits: 0 };
    if (!["completed", "success"].includes(status) || gpt26DeliveredCount(ctx, data) === null) return null;
    const credits = publicModel === gpt26Ext ? gpt26ExtActualCredits(data) : gpt26ActualCredits(data);
    return credits === null ? null : { upstream_credits: credits };
  }
  if (gpt25Models.has(publicModel)) {
    const data = body && body.data;
    if (!data || typeof data !== "object") return null;
    if (["failed", "failure", "cancelled", "canceled"].includes(data.status)) return publicModel === gpt25Ext ? { images: 0 } : { upstream_credits: 0 };
    if (!["completed", "success"].includes(data.status)) return null;
    if (publicModel !== gpt25Ext) {
      const credits = gpt25ActualCredits(data);
      return credits === null ? null : { upstream_credits: credits };
    }
    const count = gpt25DeliveredCount(ctx, data);
    return count === null ? null : { images: count };
  }
  if (publicModel === nanoBanana3Official) return nanoBanana3OfficialCompletedUsage(body);
  if (publicModel === nanoBanana3Ext) return nanoBanana3ExtCompletedUsage(ctx, body);
  if (publicModel === seedream55Model) return seedream55CompletedUsage(ctx, body);
  if (publicModel === museImage2ExtModel || flux3Models.has(publicModel) || qwen3Models.has(publicModel)) {
    return perImageCompletedUsage(ctx, publicModel, body);
  }
  if (publicModel === "seedream-5-0-pro-am") return proCompletedUsage(ctx, body);
  if (nanoBananaModels.has(publicModel)) return nanoBananaCompletedUsage(ctx, publicModel, body);
  if (!isOfficialGPTImage2(ctx.upstreamModel || ctx.model)) return null;
  const data = body && body.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const status = trimmed(data.status).toLowerCase();
  if (status === "failed") return { upstream_credits: 0 };
  if (status !== "completed") return null;
  const credits = Number(data.credits_cost);
  if (!Number.isFinite(credits) || credits < 0 || credits > 64) return null;
  return { upstream_credits: credits };
}

export function buildQueryRequest(ctx) {
  const taskId = trimmed(ctx.taskId);
  if (!taskId) throw new Error("task_id is required");
  return {
    url: ctx.baseUrl + "/v1/tasks/" + encodeURIComponent(taskId),
    method: "GET",
    headers: { Accept: "application/json", Authorization: "Bearer " + ctx.apiKey },
  };
}

export function parseTaskResult(ctx, body) {
  const raw = object(body, "invalid AM task response");
  const response = ctx.model === gpt26Ext && raw.data === undefined && raw.status !== undefined ? { code: raw.code === undefined ? 200 : raw.code, message: raw.message, data: raw } : raw;
  if (Number(response.code) !== 200) {
    return { code: Number(response.code) || 0, status: "FAILURE", progress: "100%", reason: publicMessage(response.message) || "AM task query failed" };
  }
  const data = object(response.data, "AM task response is missing data");
  if ((gpt26Models.has(ctx.model) || ctx.model === gpt26Ext) && ["completed", "success"].includes(trimmed(data.status).toLowerCase())) {
    if (gpt26DeliveredCount(ctx, data) === null) return { status: "UNKNOWN", reason: "invalid delivered image count" };
    if ((ctx.model === gpt26Ext ? gpt26ExtActualCredits(data) : gpt26ActualCredits(data)) === null) return { status: "IN_PROGRESS", progress: "99%", reason: "" };
  }
  if (gpt25Models.has(ctx.model) && ["completed", "success"].includes(trimmed(data.status).toLowerCase())) {
    if (ctx.model !== gpt25Ext && gpt25ActualCredits(data) === null) return { status: "IN_PROGRESS", progress: "99%", reason: "" };
    if (ctx.model === gpt25Ext && gpt25DeliveredCount(ctx, data) === null) return { status: "UNKNOWN", reason: "invalid delivered image count" };
  }
  const isNanoBananaOfficial = ctx.model === nanoBanana3Official || Boolean(nanoBananaModels.get(ctx.model) && nanoBananaModels.get(ctx.model).credits);
  if (isNanoBananaOfficial && ["completed", "success"].includes(trimmed(data.status).toLowerCase())) {
    if (nanoBananaOfficialActualCredits(data) === null) return { status: "IN_PROGRESS", progress: "99%", reason: "" };
  }
  const statuses = {
    submitted: "SUBMITTED",
    queued: "SUBMITTED",
    pending: "SUBMITTED",
    in_progress: "IN_PROGRESS",
    processing: "IN_PROGRESS",
    running: "IN_PROGRESS",
    completed: "SUCCESS",
    success: "SUCCESS",
    failed: "FAILURE",
    failure: "FAILURE",
    cancelled: "FAILURE",
    canceled: "FAILURE",
  };
  const status = statuses[trimmed(data.status).toLowerCase()];
  if (!status) return { status: "UNKNOWN", reason: "unrecognized AM task status: " + String(data.status || "") };
  const result = {
    status: status,
    progress: status === "SUCCESS" || status === "FAILURE" ? "100%" : progressValue(data.progress) !== undefined ? String(progressValue(data.progress)) + "%" : "",
    reason: status === "FAILURE" ? failureReason(data, "AM image task failed") : "",
  };
  return result;
}

export function listArtifacts(task) {
  if (String(task && task.status || "").toUpperCase() !== "SUCCESS") return [];
  return providerImageURLs(task).map(function (url, index) {
    return { key: artifactKey(index, url), type: "image" };
  });
}

export function buildContentRequest(ctx) {
  const urls = providerImageURLs(ctx);
  for (let index = 0; index < urls.length; index += 1) {
    if (artifactKey(index, urls[index]) === ctx.artifactKey) {
      return { url: urls[index], method: ctx.clientRequest.method, credentialless: true };
    }
  }
  throw new Error("artifact_not_found");
}

function imageMimeFromURL(url, fallback) {
  const lower = trimmed(url).toLowerCase().split(/[?#]/)[0];
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return fallback || "image/png";
}

function studioImageArtifacts(ctx, task) {
  const ctxArtifacts = ctx && ctx.artifacts && typeof ctx.artifacts === "object" && !Array.isArray(ctx.artifacts) ? ctx.artifacts : null;
  if (ctxArtifacts) {
    const mapped = [];
    for (const item of Object.values(ctxArtifacts)) {
      if (!item || typeof item !== "object" || !trimmed(item.url)) continue;
      mapped.push({
        key: trimmed(item.key) || "image-" + mapped.length,
        type: trimmed(item.type) || "image",
        url: trimmed(item.url),
        mime_type: trimmed(item.mimeType) || trimmed(item.mime_type) || imageMimeFromURL(item.url, "image/png"),
      });
    }
    if (mapped.length > 0) return mapped;
  }
  const data = imageTaskData(task);
  const images = data && data.result && Array.isArray(data.result.images) ? data.result.images : [];
  const artifacts = [];
  for (const img of images) {
    const urls = img && Array.isArray(img.url) ? img.url : (img && typeof img.url === "string" ? [img.url] : []);
    for (const url of urls) {
      if (!trimmed(url)) continue;
      artifacts.push({ key: "image-" + artifacts.length, type: "image", url: trimmed(url), mime_type: imageMimeFromURL(url, "image/png") });
    }
  }
  return artifacts;
}

export const native = {
  decodeStudioSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const envelope = object(ctx.body.value, "request body must be an object");
    const params = envelope.params && typeof envelope.params === "object" && !Array.isArray(envelope.params) ? envelope.params : {};
    const inputs = envelope.inputs && typeof envelope.inputs === "object" && !Array.isArray(envelope.inputs) ? envelope.inputs : {};
    const flat = Object.assign({}, params, { model: envelope.model });
    const model = trimmed(envelope.model);
    const capability = trimmed(envelope.capability).toLowerCase();
    if (trimmed(envelope.prompt) && !flat.prompt) flat.prompt = envelope.prompt;
    const rawImages = Array.isArray(inputs.images) ? inputs.images : Array.isArray(inputs.image) ? inputs.image : [];
    if (rawImages.length > 0 && !flat.image_urls) {
      flat.image_urls = rawImages.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    }
    if (inputs.mask && !flat.mask_url) {
      const m = Array.isArray(inputs.mask) ? inputs.mask[0] : inputs.mask;
      if (typeof m === "string") flat.mask_url = m;
      else if (m && m.url) flat.mask_url = m.url;
    }
    const extractInputURLs = function (plural, singular) {
      const raw = Array.isArray(inputs[plural]) ? inputs[plural] : Array.isArray(inputs[singular]) ? inputs[singular] : [];
      return raw.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    };
    if (isNewV14Model(model)) {
      const videos = extractInputURLs("videos", "video");
      const audios = extractInputURLs("audios", "audio");
      const documents = extractInputURLs("documents", "document");
      if (videos.length > 0) {
        if (model === nanoBanana3Ext && !flat.video_url) flat.video_url = videos.length === 1 ? videos[0] : videos;
        else if (!flat.video_urls) flat.video_urls = videos;
      }
      if (audios.length > 0 && !flat.audio_urls) flat.audio_urls = audios;
      if (documents.length > 0 && !flat.document_urls) flat.document_urls = documents;
      for (const optKey of ["task", "generation_type", "prompt_extend_mode", "system_instruction", "negative_prompt", "language", "mask_url"]) {
        if (flat[optKey] === "") delete flat[optKey];
      }
      if (model === seedream55Model) {
        if (capability === "image_layer_decomposition") {
          flat.layer_decomposition = true;
        }
        if (flat.layer_decomposition === true && (flat.background === "auto" || flat.background === "")) {
          delete flat.background;
        }
        if (flat.layer_decomposition !== true && trimmed(flat.resolution).toLowerCase() === "4k") {
          const ratioKey = trimmed(flat.size).toLowerCase() || "1:1";
          if (seedream55FourKSizes[ratioKey]) {
            flat.size = seedream55FourKSizes[ratioKey];
            delete flat.resolution;
          }
        }
      } else if (model === nanoBanana3Official || model === nanoBanana3Ext) {
        const hasMask = Boolean(trimmed(flat.mask_url) || trimmed(flat.mask));
        if (capability === "image_upscale") {
          if (model === nanoBanana3Official) flat.task = "upscale";
          else flat.generation_type = "upscale";
          if (!flat.resolution || trimmed(flat.resolution).toLowerCase() === "1k") flat.resolution = "2k";
          delete flat.size;
          delete flat.aspect_ratio;
          delete flat.background;
          delete flat.thinking_level;
          delete flat.media_resolution;
        } else if (model === nanoBanana3Official && (capability === "image_inpainting" || hasMask)) {
          if (!hasMask) throw new Error("mask_url is required for image_inpainting");
          delete flat.size;
          delete flat.aspect_ratio;
          if (flat.background === "auto" || flat.background === "") {
            delete flat.background;
          }
          delete flat.task;
          delete flat.google_search;
          delete flat.google_image_search;
        } else if (capability === "image_layer_decomposition" || flat.layer_decomposition === true) {
          flat.layer_decomposition = true;
          if (model === nanoBanana3Official) {
            if (flat.background === "auto" || flat.background === "") {
              delete flat.background;
            }
            delete flat.task;
            if (flat.google_search === false) delete flat.google_search;
            if (flat.google_image_search === false) delete flat.google_image_search;
          }
        }
      }
    }
    return native.decodeImageGeneration({ body: { kind: "json", value: flat } });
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
    const data = imageTaskData(task);
    const reason = failureReason(data, task && task.fail_reason);
    return {
      task_id: (task && task.task_id) || "",
      status: status,
      progress: (task && task.progress) || "",
      artifacts: status === "SUCCESS" ? studioImageArtifacts(ctx, task) : [],
      error: status === "FAILURE" || reason ? { code: "task_failed", message: reason || "AM image task failed" } : null,
    };
  },
  decodeImageGeneration: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const request = object(ctx.body.value, "request body must be an object");
    const model = trimmed(request.model);
    if (!isDeclaredModel(model)) throw new Error("unsupported AM image model");
    if (isNewV14Model(model) || model === gpt26Ext || gpt26Models.has(model) || gpt25Models.has(model) || nanoBananaModels.has(model) || ["seedream-5-0-lite-am", "seedream-5-0-pro-am", "z-image-turbo-am"].includes(model)) {
      const normalized = normalizeAPIMartModelRequest(model, request);
      return { kind: "submit", model: model, action: "image_generation", requestBody: normalized };
    }
    if (!trimmed(request.prompt)) throw new Error("prompt is required");
    if (request.image_urls !== undefined && (!Array.isArray(request.image_urls) || request.image_urls.length > 15 || request.image_urls.some(function (url) { return !trimmed(url); }))) {
      throw new Error("image_urls must contain at most 15 non-empty URLs");
    }
    if (request.mask_url !== undefined && !trimmed(request.mask_url)) throw new Error("mask_url must be a non-empty URL");
    if (isOfficialGPTImage2(model)) {
      if (request.n !== undefined && (!Number.isInteger(request.n) || request.n < 1 || request.n > 4)) {
        throw new Error("n must be an integer between 1 and 4");
      }
      if (request.resolution !== undefined && !["1k", "2k", "4k"].includes(trimmed(request.resolution).toLowerCase())) {
        throw new Error("resolution must be one of 1k, 2k, or 4k");
      }
      if (request.quality !== undefined && !["auto", "low", "medium", "high"].includes(trimmed(request.quality).toLowerCase())) {
        throw new Error("quality must be one of auto, low, medium, or high");
      }
    } else {
      if (request.n !== undefined && request.n !== 1) throw new Error("n must be 1");
      if (request.resolution !== undefined && !["1k", "2k", "4k"].includes(trimmed(request.resolution).toLowerCase())) {
        throw new Error("resolution must be one of 1k, 2k, or 4k");
      }
      if (request.size !== undefined && !isSupportedGPTImage2Size(request.size)) {
        throw new Error("size must be auto, a supported ratio, or a pixel size up to 3840x3840");
      }
    }
    return { kind: "submit", model: model, action: "image_generation", requestBody: request };
  },
  renderSubmitted: function (ctx, task) {
    return { code: 200, data: [{ status: "submitted", task_id: task.task_id || "" }] };
  },
  renderTask: function (ctx, task) {
    const data = imageTaskData(task);
    const response = {
      id: task.task_id || "",
      status: publicStatus(task.status),
      progress: progressValue(task.progress),
    };
    if (data.actual_time !== undefined) response.actual_time = data.actual_time;
    if (data.created !== undefined) response.created = data.created;
    if (data.completed !== undefined) response.completed = data.completed;
    if (data.result !== undefined) response.result = data.result;
    const reason = failureReason(data, task.fail_reason);
    if (reason) response.error = { message: reason };
    return { code: 200, data: response };
  },
  error: function (ctx, error) {
    return { code: error.code, message: publicMessage(error.message) };
  },
};
