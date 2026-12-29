// APIMart Midjourney task integration. This is intentionally separate from
// the APIMart image-model plugin: Midjourney exposes a task workflow with
// follow-up operations instead of an OpenAI-compatible image contract.
export const meta = {
  apiVersion: 1,
  key: "am-midjourney",
  name: "AM Midjourney",
  icon: "text:MJ",
  description: {
    en: "AM Midjourney asynchronous image and image-to-video tasks",
    zh: "AM Midjourney 异步绘图与图生视频任务",
  },
  version: "0.5.0",
  author: { name: "Tapcomfy" },
  fetchMode: "per_task",
  allowedHosts: ["api.apib.ai", "cdn.apimart.ai"],
  models: ["midjourney-am"],
  usageProfiles: [{
    models: ["midjourney-am"],
    schema: {
      documented_credits: {
        type: "number",
        unit: "credit",
        description: {
          en: "AM Midjourney credit unit price",
          zh: "AM Midjourney 积分单价",
        },
      },
    },
    examples: [
      { label: "Imagine · V9 · Fast", facts: { documented_credits: 0.5 } },
      { label: "Imagine · V9 · HD · Fast", facts: { documented_credits: 1 } },
      { label: "Imagine · V9 · Thinking · Fast", facts: { documented_credits: 1.25 } },
      { label: "Imagine · V9 · HD & Thinking · Fast", facts: { documented_credits: 1.75 } },
      { label: "Upscale · V9 · 4K", facts: { documented_credits: 1.25 } },
      { label: "Imagine · Relax", facts: { documented_credits: 0.4504 } },
      { label: "Imagine · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Imagine · Turbo", facts: { documented_credits: 1 } },
      { label: "Blend · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Edits · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Upscale · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Variation · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Reroll / Zoom / Pan · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Remix · Fast", facts: { documented_credits: 0.5504 } },
      { label: "Video · 480p", facts: { documented_credits: 2 } },
      { label: "Video · 720p · 4 outputs", facts: { documented_credits: 16 } },
    ],
  }],
  routes: [
    { method: "POST", path: "/studio/v1/tasks", type: "submit", models: ["midjourney-am"], decode: "decodeStudioSubmit", render: "renderStudioSubmitted" },
    { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderStudioTask" },
  ],
};

export const studioCatalog = {
  models: [
    {
      id: "midjourney-am",
      display_name: { "en-US": "Midjourney", "zh-CN": "Midjourney" },
      brand_id: "midjourney",
      brand_name: "Midjourney",
      kind: "image",
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      capabilities: [
        "text_to_image", "image_to_image", "image_blend",
        "imagine", "blend", "edits", "upscale", "variation",
        "high_variation", "low_variation", "reroll", "zoom", "pan",
        "remix_strong", "remix_subtle", "video",
      ],
      canvas_slots: {
        aspect_ratio: { options: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"], default: "1:1" },
        quality: { options: ["relax", "fast", "turbo"], default: "fast" },
        input_slots: [
          { key: "images", type: "image", required: false, min_count: 0, max_count: 4, accept: ["image/*"] },
        ],
        capability_input_slots: {
          text_to_image: { images: { min: 0, max: 0 }, text: { required: true } },
          image_to_image: { images: { min: 1, max: 4 }, text: { required: true } },
          image_blend: { images: { min: 2, max: 4 }, text: { required: false } },
        },
      },
      resolution_matrix: {
        strategy: "split",
        axes: {
          quality_axis: { api_field: "speed", default: "fast", options: ["relax", "fast", "turbo"] },
          ratio_axis: { api_field: "aspect_ratio", default: "1:1", options: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"] },
          aspect_ratio_axis: { api_field: "aspect_ratio", default: "1:1", options: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"] },
          quantity_axis: { api_field: "batch_size", unit: "张", default: 1, options: [1] },
        },
      },
      parameters: [
        { key: "version", type: "enum", options: ["9", "8.2", "8.1", "7", "6.1", "niji 8", "niji 7", "niji 6"], label: { "en-US": "Model Version", "zh-CN": "模型版本" } },
        { key: "hd", type: "boolean", default: false, label: { "en-US": "HD Mode", "zh-CN": "高清模式 (HD)" } },
        { key: "thinking", type: "boolean", default: false, label: { "en-US": "Thinking Mode (V9)", "zh-CN": "思考模式 (Thinking · V9)" } },
        { key: "speed", type: "enum", default: "fast", options: ["relax", "fast", "turbo"], label: { "en-US": "Speed Mode", "zh-CN": "生成速度" } },
        { key: "aspect_ratio", type: "enum", default: "1:1", options: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"], label: { "en-US": "Aspect Ratio", "zh-CN": "画幅比例" } },
        { key: "index", type: "number", min: 1, max: 4, step: 1, label: { "en-US": "Image Index", "zh-CN": "图片序号" } },
        { key: "video_type", type: "enum", default: "480p", options: ["480p", "720p"], label: { "en-US": "Video Resolution", "zh-CN": "视频分辨率" } },
        { key: "batch_size", type: "number", default: 1, min: 1, max: 4, step: 1, label: { "en-US": "Batch Size", "zh-CN": "批次数" } },
      ],
      rules: [
        { when: { capability: "upscale" }, override_prompt_required: false },
        { when: { capability: "reroll" }, override_prompt_required: false },
        { when: { capability: "image_blend" }, override_prompt_required: false },
      ],
    },
  ],
};

const FOLLOW_UP_ACTIONS = new Set(["upscale", "variation", "high_variation", "low_variation", "reroll", "zoom", "pan", "remix_strong", "remix_subtle"]);
const INDEXED_ACTIONS = new Set(["upscale", "variation", "high_variation", "low_variation", "remix_strong", "remix_subtle"]);
const ALLOWED_VERSIONS = new Set(["9", "8.2", "8.1", "7", "6.1", "5.2", "5.1", "niji 8", "niji 7", "niji 6"]);

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function object(value, message) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  return value;
}

function actionPath(action) {
  const suffix = {
    imagine: "",
    blend: "/blend",
    edits: "/edits",
    upscale: "/upscale",
    variation: "/variation",
    high_variation: "/high-variation",
    low_variation: "/low-variation",
    reroll: "/reroll",
    zoom: "/zoom",
    pan: "/pan",
    remix_strong: "/remix-strong",
    remix_subtle: "/remix-subtle",
    video: "/video",
  };
  if (suffix[action] === undefined) throw new Error("unsupported Midjourney action");
  return "/v1/midjourney/generations" + suffix[action];
}

function normalizedSpeed(value) {
  const speed = trimmed(value).toLowerCase();
  if (!speed || speed === "relax") return "relax";
  if (speed === "fast" || speed === "turbo") return speed;
  throw new Error("speed must be relax, fast, or turbo");
}

function normalizeVersionToken(raw, nijiFlag) {
  const cleaned = trimmed(raw).toLowerCase().replace(/\s+/g, " ");
  if (!cleaned) {
    return nijiFlag ? "niji 7" : "";
  }
  const nijiMatch = cleaned.match(/^niji\s*([0-9]+(?:\.[0-9]+)?)$/);
  if (nijiMatch) {
    const ver = "niji " + nijiMatch[1];
    if (nijiMatch[1] === "9") throw new Error("niji is not supported with Midjourney V9");
    if (!ALLOWED_VERSIONS.has(ver)) throw new Error("unsupported Midjourney version: " + raw);
    return ver;
  }
  const numMatch = cleaned.match(/^v?([0-9]+(?:\.[0-9]+)?)$/);
  if (numMatch) {
    const num = numMatch[1];
    if (nijiFlag) {
      if (num === "9") throw new Error("niji is not supported with Midjourney V9");
      const nijiVer = "niji " + num;
      if (!ALLOWED_VERSIONS.has(nijiVer)) throw new Error("unsupported Midjourney version: " + raw);
      return nijiVer;
    }
    if (!ALLOWED_VERSIONS.has(num)) throw new Error("unsupported Midjourney version: " + raw);
    return num;
  }
  throw new Error("unsupported Midjourney version: " + raw);
}

function parsePromptFlags(prompt) {
  const text = trimmed(prompt);
  const flags = {
    version: "",
    niji: false,
    nijiVersion: "",
    hd: false,
    thinking: false,
    draft: false,
    speed: "",
    ar: "",
    quality: false,
    repeat: false,
    cw: false,
    cref: false,
    dref: false,
    dw: false,
    stealth: false,
  };
  if (!text) return flags;

  const versionRe = /(?:^|\s)--(?:v|version)\s+([^\s]+)/gi;
  let match;
  while ((match = versionRe.exec(text)) !== null) {
    const v = normalizeVersionToken(match[1], false);
    if (flags.version && flags.version !== v && (flags.version === "9" || v === "9")) {
      throw new Error("conflicting version flags in prompt");
    }
    flags.version = v;
  }

  const nijiRe = /(?:^|\s)--niji(?:\s+([0-9]+(?:\.[0-9]+)?))?(?=\s|$)/gi;
  while ((match = nijiRe.exec(text)) !== null) {
    flags.niji = true;
    if (match[1]) {
      if (match[1] === "9") throw new Error("niji is not supported with Midjourney V9");
      flags.nijiVersion = normalizeVersionToken("niji " + match[1], false);
    } else if (!flags.nijiVersion) {
      flags.nijiVersion = "niji 7";
    }
  }

  if (/(?:^|\s)--hd(?=\s|$)/i.test(text)) flags.hd = true;
  if (/(?:^|\s)--thinking(?=\s|$)/i.test(text)) flags.thinking = true;
  if (/(?:^|\s)--draft(?=\s|$)/i.test(text)) flags.draft = true;

  const speedRe = /(?:^|\s)--(relax|fast|turbo)(?=\s|$)/gi;
  while ((match = speedRe.exec(text)) !== null) {
    flags.speed = match[1].toLowerCase();
  }

  const arRe = /(?:^|\s)--(?:ar|aspect)\s+([^\s]+)/gi;
  while ((match = arRe.exec(text)) !== null) {
    flags.ar = match[1];
  }

  if (/(?:^|\s)--(?:q|quality)(?:\s|$)/i.test(text)) flags.quality = true;
  if (/(?:^|\s)--(?:repeat(?:\s|$)|r\s+\d)/i.test(text)) flags.repeat = true;
  if (/(?:^|\s)--cw(?:\s|$)/i.test(text)) flags.cw = true;
  if (/(?:^|\s)--cref(?:\s|$)/i.test(text)) flags.cref = true;
  if (/(?:^|\s)--dref(?:\s|$)/i.test(text)) flags.dref = true;
  if (/(?:^|\s)--dw(?:\s|$)/i.test(text)) flags.dw = true;
  if (/(?:^|\s)--stealth(?=\s|$)/i.test(text)) flags.stealth = true;

  return flags;
}

function validateV9HDRatio(ratioText) {
  const value = trimmed(ratioText);
  if (!value) return;
  const match = value.match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
  if (!match) throw new Error("invalid aspect ratio for Midjourney V9 HD mode: " + value);
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new Error("invalid aspect ratio for Midjourney V9 HD mode: " + value);
  }
  const ratio = w / h;
  if (ratio < 0.25 || ratio > 4) {
    throw new Error("Midjourney V9 HD aspect ratio must be between 1:4 and 4:1");
  }
}

function resolveMidjourneyState(request) {
  if (request.hd !== undefined && typeof request.hd !== "boolean") throw new Error("hd must be a boolean");
  if (request.thinking !== undefined && typeof request.thinking !== "boolean") throw new Error("thinking must be a boolean");
  if (request.draft !== undefined && typeof request.draft !== "boolean") throw new Error("draft must be a boolean");
  if (request.niji !== undefined && typeof request.niji !== "boolean") throw new Error("niji must be a boolean");
  if (request.version !== undefined && typeof request.version !== "string") throw new Error("version must be a string");

  const promptFlags = parsePromptFlags(request.prompt);
  const bodyNiji = request.niji === true;
  const bodyVersionRaw = trimmed(request.version);
  const bodyVersion = bodyVersionRaw ? normalizeVersionToken(bodyVersionRaw, bodyNiji) : (bodyNiji ? "niji 7" : "");

  if (promptFlags.version && promptFlags.nijiVersion && (promptFlags.version === "9" || promptFlags.nijiVersion === "niji 9")) {
    throw new Error("niji is not supported with Midjourney V9");
  }
  const promptVersion = promptFlags.nijiVersion || promptFlags.version;

  if (bodyVersionRaw && promptVersion && bodyVersion !== promptVersion) {
    throw new Error("conflicting version in body (" + bodyVersion + ") and prompt (" + promptVersion + ")");
  }
  if (bodyNiji && promptFlags.version === "9") {
    throw new Error("niji is not supported with Midjourney V9");
  }

  const hd = request.hd !== undefined ? request.hd : promptFlags.hd;
  const thinking = request.thinking !== undefined ? request.thinking : promptFlags.thinking;
  const draft = request.draft !== undefined ? request.draft : promptFlags.draft;

  if (hd && draft) {
    throw new Error("hd and draft cannot be used together");
  }

  let version = bodyVersion || promptVersion;
  let autoSelectedV9 = false;
  if (thinking) {
    if (version && version !== "9") {
      throw new Error("thinking mode is only supported in Midjourney V9");
    }
    if (!version) {
      version = "9";
      autoSelectedV9 = true;
    }
  }

  const explicitBodySpeed = request.speed !== undefined && trimmed(request.speed) !== "";
  const speed = explicitBodySpeed ? normalizedSpeed(request.speed) : (promptFlags.speed || "");

  return {
    version: version,
    isV9: version === "9",
    autoSelectedV9: autoSelectedV9,
    hd: hd,
    thinking: thinking,
    draft: draft,
    niji: bodyNiji || promptFlags.niji,
    speed: speed,
    promptFlags: promptFlags,
  };
}

function documentedCredits(action, request) {
  if (action === "video") {
    const videoType = trimmed(request.video_type).toLowerCase();
    const unitCredits = videoType.includes("720") ? 4 : 2;
    const batchSize = request.batch_size === undefined ? 1 : request.batch_size;
    return unitCredits * batchSize;
  }
  if (action === "upscale") {
    const customID = trimmed(request.custom_id) || trimmed(request.customId);
    if (/upscale4/i.test(customID)) return 1.25;
  }
  if (action === "imagine") {
    const state = resolveMidjourneyState(request);
    if (state.isV9) {
      if (state.hd && state.thinking) return 1.75;
      if (state.thinking) return 1.25;
      if (state.hd) return 1;
      return 0.5;
    }
    const speed = state.speed || "relax";
    if (speed === "turbo") return 1;
    if (speed === "relax") return 0.4504;
    return 0.5504;
  }
  const speed = normalizedSpeed(request.speed);
  if (speed === "turbo") return 1;
  return 0.5504;
}

function taskData(value) {
  const outer = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return outer.data && typeof outer.data === "object" && !Array.isArray(outer.data) ? outer.data : outer;
}

function normalizeStatus(value) {
  const status = trimmed(value).toUpperCase();
  if (["NOT_START", "SUBMITTED", "QUEUED", "PENDING"].includes(status)) return "SUBMITTED";
  if (["IN_PROGRESS", "PROCESSING"].includes(status)) return "IN_PROGRESS";
  if (["SUCCESS", "COMPLETED"].includes(status)) return "SUCCESS";
  if (["FAILURE", "FAILED"].includes(status)) return "FAILURE";
  if (status === "MODAL") return "IN_PROGRESS";
  return "UNKNOWN";
}

function responseError(response, fallback) {
  const body = response && response.body;
  const error = body && body.error;
  return publicMessage(error && error.message) || publicMessage(body && body.message) || fallback;
}

function publicMessage(value) {
  return trimmed(value).replace(/\b(?:APIMart|APIB)\b/gi, "AM");
}

function publicTaskID(task) {
  return trimmed(task && task.task_id) || trimmed(task && task.id);
}

function publicTaskData(task) {
  const data = taskData(task && task.data);
  const result = Object.assign({}, data);
  result.id = publicTaskID(task);
  delete result.task_id;
  return result;
}

function taskURLs(task) {
  const data = taskData(task && task.data);
  const images = Array.isArray(data.image_urls) ? data.image_urls : [];
  const videos = Array.isArray(data.video_urls) ? data.video_urls : [];
  const urls = [];
  for (const url of images.concat(videos)) {
    if (trimmed(url)) urls.push(trimmed(url));
  }
  if (urls.length === 0 && trimmed(data.video_url)) urls.push(trimmed(data.video_url));
  return urls;
}

function artifactKey(index, url) {
  return "asset-" + index + "-" + utils.hmacSHA256(url, "new-api:apimart-midjourney:artifact-key");
}

function isVideoURL(url) {
  return /\.(mp4|webm|mov)(?:$|[?#])/i.test(url);
}

function requireTaskID(request) {
  const taskID = trimmed(request.task_id);
  if (!taskID) throw new Error("task_id is required");
  return taskID;
}

function validateModel(request) {
  const model = request.model === undefined ? "midjourney-am" : trimmed(request.model);
  if (model !== "midjourney-am") throw new Error("model must be midjourney-am");
  return model;
}

function validateImages(request, minimum, maximum, field) {
  const images = request[field || "image_urls"];
  if (!Array.isArray(images) || images.length < minimum || images.length > maximum || images.some(function (value) { return !trimmed(value); })) {
    throw new Error((field || "image_urls") + " must contain " + minimum + " to " + maximum + " non-empty URLs");
  }
}

function validateActionRequest(action, request) {
  if (request.speed !== undefined && trimmed(request.speed) !== "") {
    normalizedSpeed(request.speed);
  }
  if (action === "imagine") {
    if (!trimmed(request.prompt)) throw new Error("prompt is required");
    const state = resolveMidjourneyState(request);
    if (state.isV9) {
      if (state.niji) throw new Error("niji is not supported with Midjourney V9");
      if (state.speed === "relax") throw new Error("relax speed is not supported for Midjourney V9 imagine");
      if (state.draft) throw new Error("draft is not supported in Midjourney V9");
      if ((request.quality !== undefined && request.quality !== null && trimmed(String(request.quality)) !== "") || state.promptFlags.quality) {
        throw new Error("quality is not supported in Midjourney V9");
      }
      if ((request.repeat !== undefined && request.repeat !== null) || state.promptFlags.repeat) {
        throw new Error("repeat is not supported in Midjourney V9");
      }
      for (const forbidden of ["cw", "cref", "dref", "dw"]) {
        if ((request[forbidden] !== undefined && request[forbidden] !== null && request[forbidden] !== "") || state.promptFlags[forbidden]) {
          throw new Error(forbidden + " is not supported in Midjourney V9");
        }
      }
      if (state.promptFlags.stealth || (typeof request.extra === "string" && /(?:^|\s)--stealth(?=\s|$)/i.test(request.extra))) {
        throw new Error("stealth is not supported in Midjourney V9");
      }
      if (state.hd) {
        const explicitRatio = trimmed(request.size) || trimmed(request.aspect_ratio) || state.promptFlags.ar;
        if (explicitRatio) validateV9HDRatio(explicitRatio);
      }
    }
    return state;
  }
  if (action === "blend") validateImages(request, 2, 4);
  if (action === "edits") {
    if (!trimmed(request.prompt)) throw new Error("prompt is required");
    validateImages(request, 1, 16);
  }
  if (FOLLOW_UP_ACTIONS.has(action)) {
    requireTaskID(request);
    if (INDEXED_ACTIONS.has(action)) {
      const hasCustomID = Boolean(trimmed(request.custom_id) || trimmed(request.customId));
      if (!hasCustomID || request.index !== undefined) {
        if (!Number.isInteger(request.index) || request.index < 1 || request.index > 4) {
          throw new Error("index must be an integer between 1 and 4");
        }
      }
    }
  }
  if (action === "video") {
    const hasImages = Array.isArray(request.image_urls) && request.image_urls.length > 0;
    const hasTask = Boolean(trimmed(request.task_id));
    if (hasImages === hasTask) throw new Error("provide exactly one of image_urls or task_id");
    if (hasImages) validateImages(request, 1, 1);
    if (hasTask) requireTaskID(request);
    if (request.batch_size !== undefined && ![1, 2, 4].includes(request.batch_size)) {
      throw new Error("batch_size must be 1, 2, or 4");
    }
  }
  return null;
}

function originTaskIDs(action, request) {
  if (FOLLOW_UP_ACTIONS.has(action) || (action === "video" && trimmed(request.task_id))) return [requireTaskID(request)];
  return undefined;
}

function upstreamOriginTaskID(ctx, request) {
  const origins = Array.isArray(ctx.originTasks) ? ctx.originTasks : [];
  const origin = origins[0];
  const taskID = trimmed(origin && origin.upstreamTaskId);
  if (trimmed(request.task_id) && !taskID) throw new Error("referenced task is unavailable");
  return taskID;
}

const STUDIO_CAPABILITY_TO_ACTION = {
  text_to_image: "imagine",
  image_to_image: "imagine",
  image_blend: "blend",
  image_edit: "edits",
  image_upscale: "upscale",
  image_to_video: "video",
  text_to_video: "video",
};

const STUDIO_MIDJOURNEY_ALLOWED_FIELDS = new Set([
  "prompt",
  "speed",
  "version",
  "hd",
  "thinking",
  "size",
  "nsfw_check",
  "stylize",
  "chaos",
  "weird",
  "seed",
  "negative_prompt",
  "tile",
  "iw",
  "sw",
  "sref",
  "personalize",
  "raw",
  "style",
  "niji",
  "draft",
  "customId",
  "custom_id",
  "base64Array",
  "image_urls",
  "index",
  "task_id",
  "batch_size",
  "video_type",
  "notifyHook",
  "state",
  "botType",
  "accountFilter",
  "maskBase64",
  "dimensions",
  "motion",
  "end_image_url",
]);

export const native = {
  decodeStudioSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const envelope = object(ctx.body.value, "request body must be an object");
    const params = envelope.params && typeof envelope.params === "object" && !Array.isArray(envelope.params) ? envelope.params : {};
    const inputs = envelope.inputs && typeof envelope.inputs === "object" && !Array.isArray(envelope.inputs) ? envelope.inputs : {};
    const rawAction = trimmed(params.action) || trimmed(envelope.capability) || "imagine";
    const action = STUDIO_CAPABILITY_TO_ACTION[rawAction] || rawAction;
    const flat = { model: envelope.model };
    for (const [key, value] of Object.entries(params)) {
      if (STUDIO_MIDJOURNEY_ALLOWED_FIELDS.has(key) && value !== undefined) {
        flat[key] = value;
      }
    }
    if (!flat.speed && ["relax", "fast", "turbo"].includes(trimmed(params.mode).toLowerCase())) {
      flat.speed = trimmed(params.mode).toLowerCase();
    }
    if (trimmed(envelope.prompt) && !flat.prompt) flat.prompt = trimmed(envelope.prompt);
    const ratioCandidate = trimmed(params.aspect_ratio);
    if (!trimmed(flat.size) && flat.prompt && /^\d+:\d+$/.test(ratioCandidate) && !/(?:^|\s)--ar(?:\s|$)/i.test(flat.prompt)) {
      flat.prompt = flat.prompt + " --ar " + ratioCandidate;
    }
    if (trimmed(envelope.origin_task_id) && !flat.task_id && (FOLLOW_UP_ACTIONS.has(action) || action === "video")) {
      flat.task_id = trimmed(envelope.origin_task_id);
    }
    const rawImages = Array.isArray(inputs.images) ? inputs.images : [];
    if (rawImages.length > 0 && !flat.base64Array && !flat.image_urls) {
      flat.image_urls = rawImages.map(function (item) { return typeof item === "string" ? item : item && item.url; }).filter(Boolean);
    }
    return native.decodeSubmit({ action: action, body: { kind: "json", value: flat } });
  },
  renderStudioSubmitted: function (_ctx, task) {
    return {
      task_id: publicTaskID(task),
      status: String((task && task.status) || "SUBMITTED").toUpperCase(),
      progress: (task && task.progress) || "",
      artifacts: [],
      error: null,
    };
  },
  renderStudioTask: function (ctx, task) {
    const status = String((task && task.status) || "").toUpperCase();
    const artifacts = [];
    if (status === "SUCCESS") {
      const ctxArtifacts = ctx && ctx.artifacts && typeof ctx.artifacts === "object" && !Array.isArray(ctx.artifacts) ? ctx.artifacts : null;
      if (ctxArtifacts && Object.keys(ctxArtifacts).length > 0) {
        for (const item of Object.values(ctxArtifacts)) {
          if (item && trimmed(item.url)) {
            artifacts.push({
              key: trimmed(item.key) || "output-" + artifacts.length,
              type: trimmed(item.type) || "image",
              url: trimmed(item.url),
              mime_type: trimmed(item.mimeType) || trimmed(item.mime_type) || "image/png",
            });
          }
        }
      } else {
        const view = publicTaskData(task);
        const imageURL = view && trimmed(view.imageUrl);
        if (imageURL) artifacts.push({ key: "output-0", type: "image", url: imageURL, mime_type: "image/png" });
        const videoURL = view && trimmed(view.videoUrl);
        if (videoURL) artifacts.push({ key: "video-0", type: "video", url: videoURL, mime_type: "video/mp4" });
      }
    }
    const reason = trimmed(task && task.fail_reason);
    return {
      task_id: publicTaskID(task),
      status: status,
      progress: (task && task.progress) || "",
      artifacts: artifacts,
      error: status === "FAILURE" || reason ? { code: "task_failed", message: publicMessage(reason) || "AM Midjourney task failed" } : null,
    };
  },
  decodeSubmit: function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const request = object(ctx.body.value, "request body must be an object");
    const model = validateModel(request);
    const action = trimmed(ctx.action);
    const state = validateActionRequest(action, request);
    const body = Object.assign({}, request);
    delete body.model;
    if (trimmed(body.customId) && !trimmed(body.custom_id)) {
      body.custom_id = trimmed(body.customId);
      delete body.customId;
    }
    if (action === "imagine" && state) {
      if (state.autoSelectedV9 && !trimmed(body.version)) {
        body.version = "9";
      }
      if (state.isV9 && trimmed(body.speed).toLowerCase() === "turbo") {
        body.speed = "fast";
      }
    }
    const intent = { kind: "submit", model: model, action: action, requestBody: body };
    const origins = originTaskIDs(action, request);
    if (origins) intent.originTaskIds = origins;
    return intent;
  },
  renderSubmitted: function (_ctx, task) {
    return { code: 200, data: [{ status: "submitted", task_id: publicTaskID(task) }] };
  },
  renderTask: function (_ctx, task) {
    return publicTaskData(task);
  },
  error: function (_ctx, error) {
    return { code: error.code, message: publicMessage(error.message) };
  },
};

export function buildSubmitRequest(ctx) {
  const request = object(ctx.requestBody, "Midjourney request is required");
  const body = Object.assign({}, request);
  if (trimmed(body.customId) && !trimmed(body.custom_id)) {
    body.custom_id = trimmed(body.customId);
    delete body.customId;
  }
  if (trimmed(body.task_id)) body.task_id = upstreamOriginTaskID(ctx, body);
  return {
    url: ctx.baseUrl + actionPath(ctx.action),
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: "Bearer " + ctx.apiKey },
    body: body,
    action: ctx.action,
  };
}

export function extractUsage(ctx) {
  if (ctx.usagePurpose === "billing_ratios") return null;
  const request = object(ctx.requestBody, "Midjourney request is required");
  return { documented_credits: documentedCredits(trimmed(ctx.action), request) };
}

export function parseSubmitResponse(_ctx, response) {
  const body = object(response && response.body, "invalid AM Midjourney submission response");
  if (Number(body.code) !== 200) throw new Error(responseError(response, "AM Midjourney task submission failed"));
  const entries = Array.isArray(body.data) ? body.data : [];
  const submitted = entries[0] && typeof entries[0] === "object" ? entries[0] : {};
  const taskID = trimmed(submitted.task_id) || trimmed(submitted.id);
  if (!taskID) throw new Error("AM Midjourney submission response is missing task_id");
  return { taskId: taskID, taskData: body };
}

export function buildQueryRequest(ctx) {
  const taskID = trimmed(ctx.taskId);
  if (!taskID) throw new Error("task_id is required");
  return {
    // The Midjourney query endpoint includes image URLs and follow-up buttons;
    // the generic /v1/tasks endpoint intentionally exposes a narrower shape.
    url: ctx.baseUrl + "/v1/midjourney/" + encodeURIComponent(taskID),
    method: "GET",
    headers: { Accept: "application/json", Authorization: "Bearer " + ctx.apiKey },
  };
}

export function parseTaskResult(_ctx, body) {
  const response = object(body, "invalid AM Midjourney task response");
  if (Number(response.code) && Number(response.code) !== 200) {
    return { code: Number(response.code), status: "FAILURE", progress: "100%", reason: publicMessage(response.message) || "AM Midjourney task query failed" };
  }
  const data = taskData(response);
  const status = normalizeStatus(data.status);
  if (status === "UNKNOWN") return { status: "UNKNOWN", reason: "unrecognized AM Midjourney task status: " + String(data.status || "") };
  return {
    status: status,
    progress: status === "SUCCESS" || status === "FAILURE" ? "100%" : trimmed(data.progress),
    reason: status === "FAILURE" ? publicMessage(data.fail_reason) || publicMessage(data.message) || "AM Midjourney task failed" : "",
  };
}

export function listArtifacts(task) {
  if (String(task && task.status || "").toUpperCase() !== "SUCCESS") return [];
  return taskURLs(task).map(function (url, index) {
    return { key: artifactKey(index, url), type: isVideoURL(url) ? "video" : "image" };
  });
}

export function buildContentRequest(ctx) {
  const urls = taskURLs(ctx);
  for (let index = 0; index < urls.length; index += 1) {
    if (artifactKey(index, urls[index]) === ctx.artifactKey) {
      return { url: urls[index], method: ctx.clientRequest.method, credentialless: true };
    }
  }
  throw new Error("artifact_not_found");
}
