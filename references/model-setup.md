# 模型配置：本地 / 网关 / 宿主工具

## 配置在哪

- 模型清单：`~/.anime-story-reel/models.json`（只存非敏感描述：id、kind、baseUrl、model、apiKeyEnv）
- 密钥：工作区 `.gateway.env` 或 `~/.gateway.env`，键名 `OPENAI_API_KEY`（或模型条目的 `apiKeyEnv`）
- 当前生效项由 `active` 决定，`use <id>` 会写工作区 `.gateway.env` 的 `ENABLE_GARDEN_IMAGEGEN` / `OPENAI_BASE_URL` / `OPENAI_IMAGE_MODEL`
- **所有模型命令从同一个工作目录运行**：`use`、`status`、`check-mode`、`generate` / `edit` 都按当前目录找 `.gateway.env`。先 `cd` 到工作区根再跑，不要配完又 `cd` 进 `<slug>/` 出图，否则会找不到密钥。

`gpt-image-2/scripts/shared.js` 的读取顺序是 CLI → `process.env` → 工作区 `.env` → 工作区 `.gateway.env` → `~/.gateway.env`；已存在的环境变量优先，所以脚本写入不会覆盖用户显式设置的变量。

## 三种模式

| kind | 什么时候选 | 出图方式 | 需要什么 |
|---|---|---|---|
| `gateway` | 有 OpenAI 兼容的第三方网关 | `gpt-image-2/scripts/generate.js` / `edit.js` | baseUrl、model、API key（`keyRequired: true`） |
| `local` | 本机跑兼容接口（如本地 SD WebUI 的 OpenAI 插件） | 同上 | **必须显式 `--base-url`**、model；多数本地服务不校验真实 key，但需写占位值（`keyRequired: true`） |
| `host` | 宿主自带 ImageGen / MCP 图像工具 | 把 prompt 交给宿主工具 | 无密钥、无脚本 |

`use host` 会写 `ENABLE_GARDEN_IMAGEGEN=0`，让 gpt-image-2 走 Mode B/C，不再调脚本。

## 首次配置话术

1. `node <S>/model-config.js status --json`
2. `configured: false` 时问："用哪种方式出图？1 网关（OpenAI 兼容接口）2 本地模型 3 宿主自带图像工具"
3. 选 1/2：继续问 baseUrl 和 model 名（有默认值可直接回车），再用宿主的密钥输入机制（T3 的 `request_secret`，或其他宿主的密码框/环境变量）索取 key；把 key 写入 `.gateway.env`，**不要**让用户在聊天里直接贴密钥，也不要写进 brief.md。本地服务不校验 key 时，也写一个占位值（如 `local`），否则 `gpt-image-2` 不会进入脚本模式。
4. `add` + `use`，然后 `status` 复核：网关和本地都必须 `keyPresent: true`（本地可填占位值）；host 两者都不适用。

## 以后追加模型

用户说"再加一个模型 / 换网关 / 用另一个本地模型"时：只跑 `add --id ... --kind ...` 与 `use <id>`，不重问故事、角色和风格。`list` 可看现有模型（`*` 为当前生效）。`remove` 只是删清单条目，不删 `.gateway.env` 里的密钥。

## 常见坑

- `status` 里 `keyPresent: false` 但用户坚称配过：检查环境变量名是否和条目的 `apiKeyEnv` 一致。
- 网关返回 401/404：先确认 `OPENAI_BASE_URL` 是否带 `/v1`，模型名是否是网关实际支持的名字。
- 切到 host 后想换回网关：重新 `use <gateway-id>` 即可，脚本会覆盖 `ENABLE_GARDEN_IMAGEGEN`。
