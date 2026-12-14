# Anime Story Reel — 技能包

> 三个 Agent Skill，把一段故事做成二次元动态漫短片：备齐人物与场景、每张图先确认、让角色动起来、最后按 motion-showreel 出片并验收。

[English](./README.md)

![Anime Story Reel](./dist/imgs/covers/anime-story-reel.webp)

## 包含什么

| Skill | 作用 | 是否需要 |
|---|---|---|
| [`anime-story-reel`](./skills/anime-story-reel/README.zh-CN.md) | 入口。盘点素材、配置图像模型、跑审批循环、选动画档位、串起整条流程 | 必需 |
| [`gpt-image-2`](./skills/gpt-image-2/README.zh-CN.md) | 文生图 / 图生图，支持网关、本地 OpenAI 兼容服务、宿主图像工具 | 有任何生成项时需要 |
| [`motion-showreel`](./skills/motion-showreel/README.zh-CN.md) | 建项目、风格帧、代码动画、预览、导出与技术检查 | 必需 |
| [`svg-live2d`](./skills/svg-live2d/SKILL.md) | B 档矢量绑骨：立绘拆层、绑定、试摆、导出 MP4/GIF | 选 B 档时需要 |

[`svg-live2d`](./skills/svg-live2d/SKILL.md) **已打包**在 `skills/svg-live2d/`。B 档不用另行安装；它的 Python 脚本只要求 Python 装了 Pillow/NumPy。

## 三者怎么配合

```
故事
  └─ anime-story-reel      盘点 → 绑定决策 → 配模型 → 写提示词 → 出图审批
       ├─ gpt-image-2      生成 / 修改人物与场景
       ├─ rembg（本地）     抠掉人物背景
       ├─ motion-showreel  建项目 → 风格帧 → 时间轴 → 预览 → MP4
       └─ svg-live2d       已打包：B 档精细绑骨
```

`anime-story-reel` 不重复实现出图和渲染，只在故事与两个执行型 Skill 之间补上制作层，并守住这里最关键的一条：**凡是模型生成的图和抠图结果，都先给你看、等你确认，才继续往下走。**

完整流程、硬规则和验收节点在 [`skills/anime-story-reel/SKILL.md`](./skills/anime-story-reel/SKILL.md)。

## 环境要求

- Node.js 18+ 与 `ffmpeg`（`motion-showreel` 渲染需要）
- 有生成项时需要图像模型，三选一：
  - 网关（OpenAI 兼容，官方或第三方）
  - 本地 OpenAI 兼容服务（必须显式给 base URL）
  - 宿主自带的图像工具
- 可选：`rembg`（Python 3.11–3.13），用于本地抠图
- 已打包：`svg-live2d`，用于 B 档（其 Python 脚本需要 Pillow/NumPy）

如果人物和场景全部是本地文件，完全不需要图像模型——除非你选择给某个没有立绘的角色绑骨架；这张立绘会在你同意后才用图像模型生成。

## 安装

用 `skills` CLI 一次装全（推荐）：

```bash
npx skills add <owner>/anime-story-reel
```

按需单独装：

```bash
npx skills add <owner>/anime-story-reel -s anime-story-reel
npx skills add <owner>/anime-story-reel -s gpt-image-2
npx skills add <owner>/anime-story-reel -s motion-showreel
```

手动安装——clone 后把技能目录复制过去，并保持**同级**：

```bash
git clone https://github.com/<owner>/anime-story-reel.git
cp -r anime-story-reel/skills/* ~/.skills/          # 或 .claude/skills/ 等
```

> **保持目录结构。** `anime-story-reel` 按同级目录找 `gpt-image-2` 和 `motion-showreel`（`../gpt-image-2`、`../motion-showreel`）。只装它也能跑纯本地素材，但生成和渲染会明确提示缺哪个技能，而不是乱猜路径。

然后直接提需求：

> 把这段故事做成 30 秒的动漫短片。女主用 `/assets/rin.png` 这张本地立绘，天台场景用模型生成。黄昏暖光，钢琴配乐。

## 说明

- 密钥只写 `.gateway.env`（已在 `.gitignore` 中），不会进 `brief.md`、`models.json` 或聊天记录。
- 生成图与抠图结果按 `v1`、`v2`… 版本记录在 `<project>/qa/approvals.jsonl`。
- `svg-live2d` 已随包提供；进 B 档不再需要询问安装。
- B 档按角色逐个选：每片都会问哪些角色做立绘 + 绑骨架，记入 `qa/rig-plan.json`，之后可增删。判据见 [`skills/anime-story-reel/references/rig-decision.md`](./skills/anime-story-reel/references/rig-decision.md)。
- 想固定版本，可用 `skills` CLI 的 tag URL，和其他技能仓库一样。

## 来源说明

`gpt-image-2` 与 `motion-showreel` 取自 [Garden Skills](https://github.com/ConardLi/garden-skills)（MIT），打包进来是为了让本仓库自洽。`anime-story-reel` 是这个包的入口技能。上游问题建议回 Garden Skills 修；本仓库跟踪这里复制的版本。

## License

MIT
