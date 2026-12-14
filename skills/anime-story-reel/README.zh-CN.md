# 动漫故事短片 Skill — 把故事变成二次元短片

> 把一段故事做成动态漫风格的短片：人物和场景可以模型生成，也可以用本地已有素材；每张图都先给你看、等你确认；再让角色动起来，最后按 `motion-showreel` 的流程预览、导出、验收 MP4。

[English](./README.md) · 属于 [Anime Story Reel 技能包](../..)

![Anime Story Reel Skill](./assets/anime-story-reel.webp)

## 它做什么

`anime-story-reel` 是一个**编排型** Skill：不重复实现生图、绑骨和视频渲染，而是在故事和现有三个 Skill 之间补上制作层。

| 环节 | 复用谁 | 本 Skill 补什么 |
|---|---|---|
| 人物与场景 | [`gpt-image-2`](../gpt-image-2/README.md) | 素材盘点、提示词撰写、出图审批、版本记录 |
| 抠图 | 本地 `rembg` | `isnet-anime` 流程、安装检测、白底/黑底边缘验收 |
| 动画 | `motion-showreel` + 已打包 [`svg-live2d`](../svg-live2d/SKILL.md) | 两档动画：分层图片动画 / 矢量绑骨精修 |
| 成片 | [`motion-showreel`](../motion-showreel/README.md) | 预览 → 导出 → 技术检查，以及素材来源清单 |

最终得到一支 MP4 + 可编辑源码，而不是套模板的拼贴。

---

## 工作流

```
0 素材盘点   列出每个人物和场景，逐个决定来源
0.5 绑定决策 每片逐个问主要人物：要不要立绘 + 绑骨架？可全选/部分/随时增删
1 模型配置   只有需要生成时才做：网关 / 本地 / 宿主工具
2 提示词     用户自由描述，LLM 直接写成图像 prompt
3 素材制备   生成 → 展示 → 确认 → 重做；带背景人物抠图；绑定角色补立绘
4 立项       motion 第 1–3 步：需求 → brief → scaffold → 风格帧
5 动画       A 档分层动画（未绑定角色），B 档 svg-live2d（已绑定角色）
6 成片       motion 第 5–8 步：配乐 → 工作区预览 → 导出 → 验收
```

来源可以混用：人物用本地立绘、场景用模型生成完全合法。如果全部素材都是本地的，模型配置和生成步骤整体跳过。

---

## 硬规则

**每一次模型出图、每一次自动抠图，都必须展示给用户并等待明确确认。** 不批量出图，也不跳过确认直接进入动画或成片。用户提出修改就升一版（`v2`、`v3`…），把反馈记进 `qa/approvals.jsonl`。

用户自己提供的本地素材不算模型产物，不走“满意/重做”循环；但一旦对它做了抠图、改图或模型编辑，结果就按模型产物处理。

这比“一次生成十张挑一张”慢，但人物一致性比吞吐量更重要。

---

## 两档动画

### A 档 · 分层图片动画

把已确认的透明底人物复制成多层（后发、身体、脸、眼、手臂），每层用 `clip-path` 只露出一块，在 `render(t)` 里做呼吸、摆动、视线和发丝滞后。眨眼用同一张图做图生图生成闭眼版，避免换脸。

- 快，完整保留原画风
- 动作幅度有限
- 适合先出整片，也适合只需要“活着”的场景

参数在 `rig-lite.json`，结构和自查清单见 [`references/tier-a.md`](./references/tier-a.md)。

### B 档 · 矢量绑骨精修

某个角色需要更丰富的动作时，把已确认的图交给 `svg-live2d`：六图拆分、纯矢量重绘、填 `rig.config.js` 的锚点与时间轴、试摆、复查遮挡。坐标由 LLM 从图上估，所以试摆帧必须给用户确认后才能定稿。

B 档是可选的，只精修角色，场景仍留在 A 档。每片开场会逐个问你**哪些角色做立绘 + 绑骨架**，结果写进 `qa/rig-plan.json`，可全部/部分选择，也可随时增删；只有 `bind: true` 的角色进 B 档，其余走 A 档帧动画。判据与增删方式见 [`references/rig-decision.md`](./references/rig-decision.md)。

两档可以共存：先 A 档出整片，再挑角色进 B 档，把精修层换回 A 档场景后重新预览。

---

## 依赖

- 能读 `SKILL.md`、能运行 Node 脚本的 Agent
- [`gpt-image-2`](../gpt-image-2/README.md)：网关/本地出图时需要；全部素材是本地或使用宿主图像工具时不需要
- [`motion-showreel`](../motion-showreel/README.md)：项目、预览、导出
- 已打包：[`svg-live2d`](../svg-live2d/SKILL.md)：B 档（其 Python 脚本需要 Pillow/NumPy）
- 可选：`rembg` + Python 3.11–3.13：本地抠图

出图模型支持三种：

- 网关（OpenAI 兼容接口，官方或第三方）
- 本地 OpenAI 兼容服务（必须显式给 base URL）
- 宿主自带图像工具（不调脚本、不需要密钥）

密钥只放 `.gateway.env`，该文件已在 `.gitignore` 中；不会写进 `brief.md` 或 `models.json`。

---

## 安装与使用

把本 Skill 和两个必需同伴一起装。三个技能都在这个仓库里，一条命令就能装全；把 `<owner>` 换成托管仓库的 GitHub 账号：

```bash
# 装整个包（本 Skill + gpt-image-2 + motion-showreel）
npx skills add <owner>/anime-story-reel

# 或者单独挑
npx skills add <owner>/anime-story-reel -s anime-story-reel
npx skills add <owner>/anime-story-reel -s gpt-image-2
npx skills add <owner>/anime-story-reel -s motion-showreel

# B 档精修已随包提供
npx skills add <owner>/anime-story-reel -s svg-live2d
```

如果你的 Agent 不支持 `skills` CLI，直接 clone 本仓库，把 `skills/*` 复制到 Agent 的 skills 目录（例如 `.claude/skills/`），四个目录保持同级。

然后直接说需求，例如：

> 把这段故事做成 30 秒的动漫短片。女主用 `/assets/rin.png` 这张本地立绘，天台场景用模型生成。黄昏暖光，钢琴配乐。

Agent 会先盘点素材、按需配置模型、逐张展示生成结果，确认后才进入动画。

---

## 常见问题

**已经有角色立绘，还需要图像模型吗？**
不需要。全部人物和场景都是本地文件时，第 1–2 步跳过，不触发任何模型调用。只有抠图仍需要 `rembg`（或明确的模型改图兜底）。

**什么时候该给角色绑骨架？**
每片都会逐个问你，不会默认。判据是复用能否摊薄成本：角色长期反复出现、镜头连续运镜、全身有肢体动作、需要多表情和发丝衣摆的物理感 → 值得绑；片子短、大量硬切、以特写为主、只要嘴眼手动一下 → 帧动画更划算。要注意"从立绘推特写"只在立绘够高清且分层清楚时成立，镜头专属的表情和光仍按镜头出图更好。详见 [`references/rig-decision.md`](./references/rig-decision.md)。

**为什么不直接让视频模型生成整段？**
图像模型在单张角色设计和构图上更稳；视频模型容易在身份和细节上漂移。这个 Skill 用静帧保证画风，用代码动画控制动作。

**能用本地模型吗？**
可以。`model-config.js add --kind local` 必须显式提供 `--base-url`，不会偷偷指向 OpenAI 云端。

**B 档还要另行安装 `svg-live2d` 吗？**
不用。它已随包提供；只有它的 Python 脚本需要 Pillow/NumPy。目录缺失请重装本仓库。

**审批记录在哪？**
`<project>/qa/approvals.jsonl`，每行一条 JSON，包含阶段、名称、图片路径、版本号和反馈。

---

## 许可

MIT
