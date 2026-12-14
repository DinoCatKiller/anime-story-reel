# 素材准备：来源与自动抠图

## 素材来源

每个出场对象（人物、场景）独立决定来源，允许混用：

- **模型生成**：自由描述 → LLM 写提示词 → 文生图；基于已有图修改时用图生图。
- **本地已有素材**：用户给定绝对路径，AI 只确认内容对不对、必要时抠图，不要求重新描述。
- **宿主图像工具**：同模型生成，但不调 `gpt-image-2` 脚本，把 prompt 交给宿主工具。

全部是本地素材时，本 Skill 不触发任何模型调用，也不跑模型配置。

## 抠图方案对比

| 方案 | 适用 | 优点 | 注意 |
|---|---|---|---|
| `rembg` + `isnet-anime` | 二次元角色立绘 | 本地、免费、不上传、**不重绘**，保留原画细节 | 需要安装；Python 要求 `>=3.11 且 <3.14` |
| `rembg` + `birefnet-general` / `isnet-general-use` | 写实照片、复杂背景 | 泛化更好 | 动漫图通常不如 `isnet-anime` |
| `birefnet-portrait` | 真人头像/人像 | 面部边缘更好 | 不适用二次元 |
| 浏览器本地工具（如 BGX） | 不想装 Python | 完全本地、可选多种模型 | 需要浏览器操作，不适合自动化流水线 |
| `gpt-image-2/scripts/edit.js` | 没有本地工具时的兜底 | 不用装东西 | **会重绘**，人物细节可能变；仅在 `--via-model` 显式启用 |
| ImageMagick `convert -fuzz ... -transparent` | 纯色背景 | 零依赖 | 只适合纯色底，动漫复杂背景会留下残影 |

## 安装 rembg（本机情况）

**流程：需要抠图 → 先跑 `node <S>/remove-bg.js --check` → 根据 `available` 决定。** 返回 `false` 时停下来提示用户在自己的终端安装，等用户确认装好并重跑 `--check` 后再继续；不要擅自安装，也不要假装已经装好。

提示用户时可直接说："这张素材需要抠图，但本地抠图工具 rembg 还没装。请在你的终端运行下面的命令，装完告诉我。" 同时给出备选：图像模型改图（会重绘）或用户直接提供透明底版本。

rembg 要求 Python >=3.11 且 <3.14。如果系统的 `python3` 不在此范围（例如 3.14），不要往系统 Python 里装，用 `uv` 装一个 3.12 的隔离工具：

```bash
uv tool install --python 3.12 "rembg[cpu,cli]"
rembg --help
```

有 NVIDIA GPU 时可改成 `rembg[gpu,cli]`，但要先确认 CUDA/cuDNN 匹配；失败就回退 CPU 版。首次运行会下载模型权重（几十 MB 到 1 GB 不等），之后离线可用。

## 命令

```bash
# 动漫人物，默认 -dc 去色边
rembg i -m isnet-anime input.png output.png

# 发丝被切掉时用 alpha matting 重估边缘（慢，可能不收敛）
rembg i -m isnet-anime -a input.png output.png

# 形状和颜色都有问题：先重估 alpha，再去色边
rembg i -m isnet-anime -a -dc input.png output.png

# 只导出 alpha 蒙版，便于人工修边
rembg i -m isnet-anime -om input.png mask.png

# 整个文件夹批处理
rembg p -m isnet-anime input_dir/ output_dir/
```

通过本 Skill 调用时统一走 `scripts/remove-bg.js`，它会检测 rembg 是否可用并给出安装提示。

## 三个边缘概念别混

- **形状不对**（发丝被切掉、半透明衣料断掉）：用 `-a` 重估 alpha 覆盖范围。
- **颜色残留**（背景已透明，但叠到白底上有蓝/绿光圈）：用 `-dc` 去色污染，只改 RGB 不改 alpha；本 Skill 默认就带 `-dc`，只有确认它帮倒忙时才加 `--no-dc`。
- **二者都有**：`-a` 和 `-dc` 可以同时用；先解决形状，再去色边，不要默认把所有开关叠满。

## 验收清单

抠完必须把结果展示给用户并等确认，自己先做这些检查：

1. 白底和黑底各合成一张看：白底看亮色光晕，黑底看暗色残边。
2. 对照原图看发丝、衣料半透明区、武器/饰品边缘是否断裂。
3. 确认背景真的全透明（不是白色），再进动画。
4. 不满意时换模型或换边缘模式重试，记录版本号与所用模型。

## 许可

`rembg` 本体是 MIT，但**模型权重各有许可**：默认 `bria-rmbg` 的商用有限制，`isnet-anime` 需查对应模型卡。交付时记录用了哪个模型、日期与素材来源；商用前核对许可。
