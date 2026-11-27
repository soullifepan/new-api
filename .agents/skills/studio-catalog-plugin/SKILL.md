---
name: studio-catalog-plugin
description: 为 cines/OEM 接入新的 Studio Catalog 模型插件（JS Task Plugin 与同步 Go 模型），包含 export const studioCatalog 规范、共享 POST/GET /studio/v1/tasks 同构信封、origin_task_id、产物签名下载、本地测试与线上只读验证；不用于修改上游核心引擎。
---

# Studio Catalog 新模型插件接入指南

用于向 `GET /api/studio/v1/catalog` 与共享任务入口 `POST/GET /studio/v1/tasks` 接入新模型（JS Task Plugin 或同步 Go 音频/媒体模型），供 cines/OEM 客户端统一发现、展示参数/定价并提交任务。

开始前请结合阅读：
- 底层插件协议与计费文案：[new-api-task-plugin-development](../new-api-task-plugin-development/SKILL.md) 与 `docs/plugin-api/v1.md`
- 计费安全与表达式：`.agents/rules/billing.md` 与 `pkg/billingexpr/expr.md`
- cines 独立服发布与回滚：[cines-server-deployment](../cines-server-deployment/SKILL.md)

## 1. 0 侵入上游核心红线

- **严禁修改上游核心文件**：`pkg/jsplugin/`、`model/pricing.go`、`controller/task_plugin.go`、`router/task-plugin-protocol-router.go`、`middleware/auth.go` 必须保持 0 改动，确保上游合并零冲突。
- **禁止插件 `meta.key` 取名 `studio`**：否则会触发 `key_namespace` 冲突，导致其他插件的 `/studio/v1/tasks` 顶层共享路由被跳过。
- **所有 Studio 目录聚合与双鉴权逻辑收口在** `studio/catalog.go` 与 `controller/studio_catalog.go`（`router/api-router.go` 与 `middleware/access_token_routes.go` 仅保留最小单行注册）。
- **权限先行红线**：`studio/catalog.go` 始终先确定当前用户或 API Token 的可见模型集合（含 `token.Group` 与 `model_limits`），再关联 `model.GetPricing()` 与 `studioCatalog`；严禁公开定价授予模型可见权限。

## 2. `export const studioCatalog` 字段规范

`studio/catalog.go` 通过上游原生 `plugin.Engine.HasExport("studioCatalog")` 与 `plugin.Engine.Export(ctx, "studioCatalog")` 提取插件目录项。每个导出的 `model.id` **必须**已在 `meta.models` 中声明（否则聚合层直接忽略，防止跨插件劫持）。

```js
export const studioCatalog = {
  models: [
    {
      id: "vendor/model-id",
      display_name: { "en-US": "Model Name", "zh-CN": "模型名称" },
      brand_id: "vendor",
      brand_name: "Vendor",
      kind: "video", // "image" | "video" | "audio" | "tool" | "text"
      protocol: "studio_task_v1",
      endpoint: "/studio/v1/tasks",
      extra_endpoints: { asset: "/vendor/v1/api/asset" }, // 可选：非任务类的同步/独立资源路由
      is_new: true,
      capabilities: ["text_to_video", "image_to_video", "draft", "regeneration"],
      canvas_slots: {
        aspect_ratio: { options: ["16:9", "9:16", "1:1"], default: "16:9" },
        quality: { options: ["standard", "high"], default: "standard" }, // 按需
        duration: { options: [5, 10], default: 5 },                      // 按需
        count: { min: 1, max: 4, default: 1 },                           // 按需
        draft_toggle: true,                                              // 支持 480p 草稿时声明
        input_slots: [
          { key: "images", type: "image", required: false, min_count: 0, max_count: 9, accept: ["image/*"] },
        ],
      },
      resolution_matrix: [
        { resolution: "480p", aspects: ["16:9", "9:16", "1:1"] },
        { resolution: "1080p", aspects: ["16:9", "9:16", "1:1"] },
      ],
      parameters: [
        { key: "resolution", type: "enum", default: "1080p", options: ["480p", "1080p"], label: { "en-US": "Resolution", "zh-CN": "分辨率" } },
        { key: "draft_mode", type: "boolean", default: false, label: { "en-US": "Draft Mode (480p)", "zh-CN": "草稿模式 (480p)" } },
      ],
      rules: [
        { when: { draft_mode: true }, lock_params: { resolution: "480p" } },
        { when: { capability: "regeneration" }, override_prompt_required: false },
      ],
    },
  ],
};
```

以下字段由 `studio/catalog.go` 自动注入，插件**无需**手写：
- `plugin_key`：自动填充为 `plugin.Meta.Key`
- `enabled_groups`：`pricing.EnableGroup` 与当前用户/Token 可用分组的交集
- `supported_endpoint_types`：来自 `model.Pricing`
- `billing`：同时提供紧凑字段（`mode`, `expr`, `usage_schema`, `examples`）与完整 `/api/pricing` 对齐字段（`quota_type`, `model_ratio`, `completion_ratio`, `model_price`, `billing_mode`, `billing_expr`, `billing_usage_schema`, `billing_usage_examples`, `billing_plugin_variants`）

## 3. 共享 `/studio/v1/tasks` 路由与同构信封

### 3.1 `meta.routes` 声明

```js
routes: [
  { method: "POST", path: "/studio/v1/tasks", type: "submit", models: Object.keys(MODELS), decode: "decodeStudioSubmit", render: "renderStudioSubmitted" },
  { method: "GET", path: "/studio/v1/tasks/:task_id", type: "query", render: "renderStudioTask" },
  // 如有同步/独立资产管理接口，原样保留并通过 studioCatalog.extra_endpoints 暴露，不强塞进 tasks
],
```

- `POST /studio/v1/tasks` **必须声明精确 `models: [...]`**，宿主会在进入 JS 钩子前按顶层 `model` 精准筛选候选插件。
- `GET /studio/v1/tasks/:task_id` 禁止声明 `models`，宿主按数据库中 `task_id` 的 `platform` 精准路由回原插件，零广播、无跨插件泄漏。
- 保留全部底层 driver hooks（`buildSubmitRequest` / `parseSubmitResponse` / `buildQueryRequest` / `parseTaskResult` / `extractUsage` / `extractUsageOnComplete`）与计费不变量不动；`decodeStudioSubmit` 只负责把 Studio 信封解包为插件原有的规范 `requestBody`。

### 3.2 统一请求信封与同构响应信封

客户端提交至 `POST /studio/v1/tasks` 的标准请求信封：

```json
{
  "model": "vendor/model-id",
  "capability": "text_to_video",
  "prompt": "...",
  "inputs": {
    "images": [{ "url": "https://..." }],
    "media": [{ "url": "https://...", "duration_seconds": 20 }]
  },
  "params": { "resolution": "1080p", "duration": 5 },
  "origin_task_id": "task_xxx"
}
```

`renderStudioSubmitted` 与 `renderStudioTask`（含同步 `immediate` 终态与异步轮询态）必须返回完全同构的 5 字段信封：

```js
{
  task_id: task.task_id || "",
  status: String(task.status || "SUBMITTED").toUpperCase(), // SUBMITTED | QUEUED | IN_PROGRESS | SUCCESS | FAILURE
  progress: task.progress || "",
  artifacts: status === "SUCCESS" ? mapArtifacts(ctx, task) : [], // [{ key, type, url, mime_type }]
  error: status === "FAILURE" || failReason ? { code: "task_failed", message: failReason || "task failed" } : null,
}
```

### 3.3 `origin_task_id` 与产物签名下载

- **`origin_task_id -> originTaskIds`**：仅当该模型在 `buildSubmitRequest` 中**真实依赖**同插件的前序网关任务（如 Seedance 480p Draft -> Final 再生、H3 Regeneration、Midjourney 后续操作）时，才在 `decodeStudioSubmit` 返回 `intent.originTaskIds = [originTaskID]`。如果模型仅读取 `inputs.*.url` 而不需要查前序任务（如 `el-tools` 配音），**不要**把客户端透传的 `origin_task_id` 放进 `originTaskIds`，否则宿主会在 `stage=origin_task` 返回 400 `origin_task_not_found`。
- **产物签名下载**：插件实现 `listArtifacts(task)` 与 `buildContentRequest(ctx)` 后，宿主在 `GET /studio/v1/tasks/:task_id` 查询时会自动向 `renderStudioTask(ctx, task)` 注入 `ctx.artifacts`（带网关签名下载 URL `/v1/tasks/:id/artifacts/:key/content?access=...`）。`renderStudioTask` 应优先读取 `ctx.artifacts`，仅在离线 fixture 无 `ctx.artifacts` 时回退上游结果 URL。

## 4. 同步 Go 模型注册（`studio/catalog.go`）

对于走 Go 同步中继（非 JS 异步任务）的模型（如 ElevenLabs TTS `/v1/audio/speech` + `/v1/audio/speech/with-timestamps`、Music `/v1/music`、Sound `/v1/sound-generation`）：
1. 在 `studio/catalog.go` 的内置目录表（如 `builtinElevenLabsCatalogModels()`）中声明 `StudioCatalogModel` 元数据：`kind`, `protocol`, `endpoint`, `extra_endpoints`, `voice_endpoints`, `capabilities`, `parameters`（例如 TTS `response_format` 选项为 `["mp3", "wav"]`；不支持时间戳的型号如 `eleven_v4_turbo` 不含 `with_timestamps`）。
2. 目录优先级：`JS 插件 studioCatalog` > `Go 内置目录表` > `基于 model.Pricing 的最小结构补齐`。
3. `GET /api/studio/v1/catalog` 鉴权与缓存：
   - `controller.StudioCatalogAuth()` 自动兼容 `Bearer sk-...` 或无 `New-Api-User` 的 opaque relay key（走 `middleware.TokenAuthReadOnly()`，按 `token.Group` + `model_limits` 过滤）与浏览器 Session / Dashboard JWT / PAT（走 `middleware.UserAuth()`）。
   - `catalog_version` 基于 `jsplugin.DefaultRegistry.Generation().Number` + 币种 + 分组倍率 + 过滤后模型列表哈希生成，响应头返回 `ETag`，命中 `If-None-Match` 返回 `304 Not Modified`。

## 5. 本地测试与线上只读验证清单

### 5.1 本地验收门禁

```bash
go test -v ./studio/...
go test ./router/... -run "TestStudio|TestPlugin|TestAccessToken"
go test ./middleware/... -run "TestTaskPlugin|TestAccessToken"
go test ./pkg/jsplugin/...
go test ./plugins/...
go build ./...
# 确认上游核心 0 改动（输出必须为空）
git diff --stat upstream/main..HEAD -- pkg/jsplugin/ model/pricing.go router/task-plugin-protocol-router.go controller/task_plugin.go middleware/auth.go
```

新增插件时，在 `studio/catalog_test.go` 的聚合测试中补充该插件的注册与 `studioCatalog` 断言，并在插件对应 Go 测试中验证 `decodeStudioSubmit` / `renderStudioSubmitted` / `renderStudioTask` 及 `origin_task_id`（如适用）。

### 5.2 部署与线上免费只读验证（严禁发起付费生成）

1. 按 [cines-server-deployment](../cines-server-deployment/SKILL.md) 做好 PG 备份与旧二进制保留；同步插件前检查 PG `task_plugins` 是否存在同名 `active=true` 覆盖行（**包含内置插件** `el-tools`/`rh-audio`/`rh-tools`），插入递增版本号的新行并将旧行置 `active=false` 以保留一键回滚能力。
2. 原子切换 `current` symlink 并 `docker compose ... up -d --no-deps --force-recreate new-api`（不要仅 `docker restart`）。
3. 免费只读检查：
   - `GET https://llm.cines.ai/api/status` 返回 `200`，版本与构建一致；
   - `GET https://llm.cines.ai/api/pricing` 返回 `200`，新模型与定价缓存生效；
   - `GET https://llm.cines.ai/api/studio/v1/catalog`：无认证 / 无效 key 返回 `401`；有效凭据返回 `200` + `ETag`；携带 `If-None-Match` 返回 `304`；
   - `POST https://llm.cines.ai/studio/v1/tasks` 无认证返回 `401`（证明共享路由已挂载，非 `404`）；
   - `docker logs cines-newapi` 无插件编译错误或路由冲突告警。
