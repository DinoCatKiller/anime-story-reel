# B 档：用 svg-live2d 做精细微调

## 前置检查

B 档首次使用前，先确认 svg-live2d 已安装：

```bash
# 技能通常并排安装；<S> 是本 Skill 的 scripts/ 目录
ls <S>/../../svg-live2d/SKILL.md 2>/dev/null
```

- 存在：按下面流程走。
- 不存在：**停下来问用户是否安装**，给出从 `https://github.com/YYY-ZSJ/svg-live2d.git` 只复制 `svg-live2d/` 子目录到 Agent 的 skills 目录（与本 Skill 同级）的做法。不要擅自下载、复制或改它的仓库。
- 它的 `scripts/*.py` 需要 Python 与 Pillow/NumPy；Windows 便携运行库在 `svg-live2d.cmd`，Linux 下直接用 Python/Node 命令。

## 和 A 档的衔接

B 档不是另起炉灶：它拿 A 档已确认的角色定稿图作为原画，只对该角色做精细版。通常在 A 档能完整播放、且用户挑中某个角色后再进入。

1. 读 `svg-live2d/SKILL.md`，按其工作流走：六图拆分 → 纯矢量重绘 → 试摆 → 复查遮挡 → 成片。
2. 原画用 `qa/characters/` 或 `qa/cutouts/` 里对应 `<id>`、`--verdict ok` 的那一版。
3. 生成的分层 SVG、`rig.config.js`、试摆帧放到 `<project>/characters/<id>/tier-b/`，不覆盖 A 档素材。
4. 凡是 B 档过程中产生的新图（拆分图、补画参考、材质对照），同样遵守"每次出图展示并等确认"的硬规则；用 `<S>/approval.js record --stage rig --name <id> ...` 记录。

## 必须人工确认的点

`rig.config.js` 里的坐标都是原图像素值，LLM 从图上估的会有偏差：

- `body.anchor`（触地点）、`head.pivot`（颈部中心）
- `arms[].shoulder` / `wrist`、`skirt.waistY` / `hemY`
- `strands` 里每根发缕的角度、`eyes` 的遮挡与视线配置

填完后必须渲试摆帧，对照原图看：发丝是否穿过手背、半透明衣料是否露底、眼睛是否被头发挡住、动作幅度是否越界。把试摆帧给用户看并问"这样可以吗"，确认后才进入成片。

## 回到 A 档

B 档成片的角色素材替换回 A 档场景时：保持 `timeline.js` 的镜头与时间轴不变，只换角色层，然后重新走 motion-showreel 的工作区预览与导出验收。不要把 B 档的 8 秒循环直接当整片交付。

**alpha 是关键**：MP4 不支持透明通道。换层优先用 PNG 序列、带 alpha 的 GIF/WebM；如果 B 档只导出了不透明 MP4，先抠底（或让 B 档导出透明帧序列）再合成，不能直接把不透明视频叠到场景上。
