---
name: anime-story-reel
description: 把故事做成动态漫风格短片。人物和场景都可以来自模型生成（文生图/图生图）或用户已有的本地素材；模型产物每次都展示并等用户确认，不满意按反馈重做，本地带背景的人物可自动抠成透明底。每片开场先逐个问主要人物要不要做立绘并绑定骨架（可全部/部分/随时增删），再按决定让角色动起来（A 档整体效果分层代码动画 / B 档 svg-live2d 纯矢量精细微调），最后按 motion-showreel 的确定性渲染、预览验收导出 MP4。模型支持本地、网关与宿主工具，首次使用引导配置、以后可随时追加。
---

# 动漫故事短片：素材 → 动起来 → 成片

把一段故事做成有精美二次元人物和场景的动态漫短片。核心是三件事：**先把素材备齐（人物和场景，模型生成或用本地已有素材，必要时自动抠图）→ 再让人动起来（A/B 两档）→ 最后按 motion-showreel 的规矩出片**。

## 与其他 Skill 的分工（不要重复实现）

| 环节 | 复用谁 | 入口 |
|---|---|---|
| 文生图 / 图生图 | `gpt-image-2` | `gpt-image-2/scripts/generate.js`（生图）、`edit.js`（改图）、`check-mode.js`（探测模式）、`references/portraits-and-characters/character-sheet.md`、`references/storyboards-and-sequences/anime-key-visual.md`（均为内部参考） |
| 抠图 | 本 Skill | `scripts/remove-bg.js`，优先本地 `rembg` 的 `isnet-anime`；详见 `references/asset-prep.md` |
| 精细绑骨 | `svg-live2d` | `svg-live2d/SKILL.md`、`template/rig.config.js`、`template/puppet.js`、`references/01_拆分与参考图.md` ~ `08_智能体绑定与复查.md` |
| 成片与验收 | `motion-showreel` | 全部工作流、`scripts/editor.mjs`（预览）、`build.sh` / `render.mjs`（导出）、`inspect.mjs qa`（技术检查） |

本 Skill 只负责**编排、素材盘点、模型配置、出图审批、两档动画的接入**，不改动上面三个 Skill 文件。`<S>` 指本 Skill 的 `scripts/`，`<G>` 指 `gpt-image-2` 的 `scripts/`，`<M>` 指 `motion-showreel` 的根目录，`<project>` 就是 `<slug>/` 项目目录。

## 硬规则：凡模型出图或抠图结果，必须给用户看并等确认

1. 每一次图像模型产出（文生图、图生图、重做版、换姿势/表情/场景）以及自动抠图结果，生成后**立刻停下**，不得连续批量出图，也不得直接进入动画或成片。
2. 用 Markdown 把图嵌进回复：`![<角色/场景名> v<N>](/abs/path.png)`，并给出绝对路径。宿主不能内嵌时至少给绝对路径，并明确说"已生成，请打开看"。
3. 明确问一句：**"满意吗？不满意告诉我哪里改，我重做。"**
4. **等用户明确确认**（满意 / 可以 / 通过 / 就用这版）才进入下一步。用户提了修改意见 = 不满意，按意见改 prompt 或改用图生图重做，版本号 +1，再展示、再问。
5. 每次结果都记一条：`node <S>/approval.js <project> record --stage character|scene|cutout|rig --name <id> --image <abs> --iteration <n> --verdict ok|redo --note "<反馈>"`。
6. `--verdict redo` 也要记录，下一次文件名用 `<S>/approval.js <project> next --stage <stage> --name <id>` 取号，保证每一版可追溯。
7. **用户直接提供的本地素材不算模型产物**：只确认路径与文件是否选对（尤其别把角色和场景弄混），不需要走满意/重做循环。但一旦对它做了抠图、改图或模型编辑，结果就按本规则展示确认。

例外：用户明确说"这次不用给我看，你自己定"，在对应 `record` 的 `--note` 里写 `user waived review` 记录授权后，可跳过某次确认；交付时把跳过的版本一并给出。

## 工作流

```
0 素材盘点 ── 逐个标记来源：模型生成 / 本地素材 / 宿主工具；人物和场景都要盘
0.5 绑定决策 ── 🛑 逐个问主要人物：要不要做立绘 + 绑骨架？可全选/部分选/随时增删 → qa/rig-plan.json
1 模型配置 ── 仅在有生成项时做，首次引导添加，以后可随时 add
2 描述 → 提示词 ─ 用户用自己的话描述 → LLM 直接写成提示词（仅生成项）
3 素材制备 ── 生成项走审批循环；本地项确认路径；带背景人物抠图；绑定角色补立绘 → 🛑 都展示等确认
4 立项与风格 ─ motion 第 1–3 步：需求 → brief.md → scaffold → 风格帧 → 🛑 等确认
5 动画 ────── A 档（未绑定角色）/ B 档（已绑定角色），可共存、可先 A 后 B
6 成片 ────── motion 第 5–8 步：配乐 → 工作区预览 → 导出 → 技术检查与审片
```

工作目录用 motion-showreel 的约定：在当前目录下建 `<slug>/`。素材阶段就可以先建 `<slug>/qa/`：人物与场景原图放 `qa/characters/`、`qa/scenes/`，抠图结果放 `qa/cutouts/`，审批记录放 `qa/approvals.jsonl`。第 4 步的 `scaffold.sh` 只拒绝覆盖已有 `index.html`，不会清空 `qa/`，所以先备素材、后建项目是安全的。

**顺序不能颠倒**：动画参数（画幅、镜头、时间轴、`rig-lite.json`）都落在 motion 项目里，必须先把第 4 步的项目和风格确认完，再进第 5 步；否则会出现“素材做完了，却没有工程可放”的空转。

### 第 0 步：素材盘点

从故事里列出需要出场的**人物**和**场景**，逐个问（或从用户已给的信息里判断）来源：

| 来源 | 处理方式 |
|---|---|
| 模型生成 | 进第 1、2、3 步；可文生图，也可基于已有图做图生图 |
| 本地已有素材 | 记下绝对路径，进第 3 步确认；不要求用户重新描述 |
| 宿主图像工具 | 同"模型生成"，但不调脚本，直接把 prompt 交给宿主工具 |

一个项目里可以混用：人物用本地素材、场景用模型生成，或者反过来。**只要有任何一项需要模型 → 第 1 步；全部是本地素材 → 跳过第 1、2 步，直接第 0.5、3、4、5、6 步**，不触发任何模型调用（第 0.5 步要补立绘时例外，须征得同意）。

**先确认最终画幅和时长**（16:9 / 9:16 / 1:1，大约多少秒）。这一步只问这一句，不展开 motion 的完整需求表；场景尺寸依赖它，人物立绘用竖幅不受影响。画幅还没定时，先只做人物，等第 4 步需求确认后再回第 3 步补场景，避免按错比例重出一遍。

用户说"用我找好的那张"时，不要坚持生成；先 `Read`/看图确认内容对得上，再继续。

### 第 0.5 步：绑定决策（每片必问，可随时增删）

盘完人物后、制备素材前，**逐个问主要人物**：要不要做一张干净立绘并绑定骨架（B 档）。这是每片固定的确认点，不能跳过，也不能默认全绑或全不绑。

问法与选项见 `references/rig-decision.md`，要点：

1. 列一张人物表（角色 / 出场情况 / 绑不绑），让用户逐个选：**全部绑** / **都不绑** / **只绑某几个** / **给 X 加绑** / **Y 改成不绑**。
2. 给建议但不替用户勾选。判据是"复用次数 × 时长 × 机位数"：角色长期反复出现、单镜持续待着动、连续运镜不切、全身有肢体动作、多表情复用、发丝衣摆要物理感 → 值得绑；片子短、大量硬切、以特写为主、只要嘴眼手动一下、只有合成位图 → 不值得绑。**从立绘推特写只在立绘够高清且分层清楚时成立**，镜头专属的表情和光仍按镜头出图更好。
3. 用户没明确回答就再问一次，不擅自决定。
4. 决定写进 `<project>/qa/rig-plan.json`（`bind` / `stand` / `reason` / `version`），后续第 3 步补立绘、第 5 步选 A/B 档都以它为准。
5. `bind: true` 的角色必须有一张干净立绘；没有就先说明"从特写反推立绘会用图片模型重绘、保真度低"，经同意后生成，走第 3 步审批循环。**这是唯一真正需要图片模型的环节**，别的地方不要把"矢量重绘"说成需要生图模型。
6. 用户中途要增删绑定：改 `rig-plan.json`（version +1，不删资产）；新增走立绘+B 档，移除只改计划、回 A 档；整片已导出后改，必须重走预览与导出验收。

### 第 1 步：模型配置（仅在有生成项时做）

先探测：`node <S>/model-config.js status --json`。

- 返回 `configured: false` → 问用户选 **本地 / 网关 / 宿主工具** 之一：
  - **网关**：`add --id <id> --kind gateway --base-url <url> --model <name> --api-key-env <ENV>`，再 `use <id>`。base-url/model 可省略（默认 OpenAI 官方 + `gpt-image-2`）。
  - **本地**：`add --id <id> --kind local --base-url <url> --model <name>`，再 `use <id>`。本地必须显式给 base-url（例如 `http://127.0.0.1:8000/v1`），脚本不会替你猜；本地服务通常不校验真实 key，但仍要写一个占位值让 `keyRequired` 通过。
  - 两种脚本模式的密钥都用宿主的密钥输入机制（T3 的 `request_secret`、其他宿主的密码框/环境变量），只写入工作区 `.gateway.env` 的 `OPENAI_API_KEY`（或指定变量），**绝不写进 brief.md、models.json 或聊天记录**。配置存 `~/.anime-story-reel/models.json`。
  - 本地服务若不需要 key，也要写一个占位值（如 `OPENAI_API_KEY=local`）：`gpt-image-2` 以 key 是否存在判断能否走脚本模式。
  - **宿主工具**（宿主自带 ImageGen 等）：`add --id host --kind host` + `use host`。此后不调脚本，直接把 prompt 交给宿主图像工具，图落到同一路径。
- 已经配置好 → 直接用 `status` 报告的模式，不重复问。
- 配完或沿用已有配置后，都跑一次 `node <G>/check-mode.js --json` 复核实际生效的运行时模式；若 `keyRequired: true` 但 `keyPresent: false`，先要 key，不要直接出图。

用户以后说"加个模型 / 换模型 / 用另一个网关"：只跑 `add` + `use`，不要重走需求确认。

**工作目录要一致**：`use` 把配置写进当前目录的 `.gateway.env`，`generate`/`edit`/`check-mode` 也从当前目录读。先 `cd` 到工作区根，再跑这一整条链；不要配完又 `cd` 进 `<slug>/` 出图。

### 第 2 步：描述 → 提示词（仅生成项）

**用户只负责用自己的话描述，不要让用户填任何字段表。** 人物和场景都一样：一句话、一段话、比喻、参考图、喜欢的作品气质都行，想到什么说什么，没有顺序、格式和必填项。

LLM 把自由描述直接写成图像提示词，然后进第 3 步出图：

- `gpt-image-2/references/portraits-and-characters/character-sheet.md` 和 `storyboards-and-sequences/anime-key-visual.md` 是**读给你自己听的内部参考**，用来判断什么样的描述能出好图；不是给用户填的表，也不要把字段清单原样抛给用户。
- 用户没说但故事需要的东西（人物的配色/服装/气质、场景的光线/时间/氛围），按故事氛围合理补全；允许加入参考里没列到的元素，也**不要因为参考里没有就删掉用户明确提到的特征**。
- 只在对出图走向有实质影响、确实无法确定时才问一句针对性的问题；其余自行默认，并把补了什么、为什么补写进摘要。
- 人物提示词存 `<project>/qa/characters/<id>-prompt.md`，场景提示词存 `<project>/qa/scenes/<id>-prompt.md`。首次展示图片时把提示词一起给用户看。**这一步不单设确认节点**：用户看到图后再一并反馈，描述要改就直接改提示词重出，不必回填任何表格。

### 第 3 步：素材制备与确认循环

**A. 模型生成项（人物或场景）**

1. 取号 `node <S>/approval.js <project> next --stage character|scene --name <id>`。
2. 文生图（网关/本地）：
   `node <G>/generate.js --promptfile <project>/qa/<kind>/<id>-prompt.md --image <project>/qa/<kind>/<id>-v<n>.png --size 1024x1536 --background transparent --json`
   - 人物用竖幅 `1024x1536` + 透明底；场景按最终画幅出图，不要透明底。模型不一定原生支持任意尺寸：先试 `1536x1024`（16:9 近似），需要 1920×1080 时由 motion 层裁切/放大，**不要假设网关接受 `1920x1080`**。
   - 某些网关不支持 `--background transparent`：先出纯色/白底，再走第 3 步 C 的本地抠图；不要因为一次 400 就判定模型不可用。
   - 宿主工具模式：把同一份 prompt 传给宿主图像工具，保存到同一路径。
3. **立刻执行上面的硬规则**：嵌图 → 问满意 → 等回复。
4. 不满意：把用户反馈翻成具体修改指令，优先用图生图保住已认可的部分：
   `node <G>/edit.js --image <上一版> --prompt "<反馈改写后的指令>" --output <project>/qa/<kind>/<id>-v<n+1>.png --json`
   然后重新展示。满意则记录 `--verdict ok`，进入下一项。

**B. 本地已有素材**

1. 确认绝对路径，检查文件存在且内容对得上（看图，不要只看文件名）。
2. 人物素材带背景、后续需要透明底时 → 走下面抠图；场景素材通常不需要抠图。
3. 未经修改的本地素材直接进第 4 步，不记 `approval`（它是用户自己选的）；若做了抠图/改图，按硬规则展示并记 `--stage cutout`。

**C. 自动抠图（带背景的人物素材）**

只要出现"本地人物素材带背景、需要透明底"的情况，**先检测、再提示安装，不要默认它已经装好，也不要擅自安装**：

```bash
node <S>/remove-bg.js --check
```

- 返回 `available: true` → 直接抠图：
  `node <S>/remove-bg.js <原图绝对路径> <project>/qa/cutouts/<id>-cut.png --model isnet-anime`
- 返回 `available: false` → **停下来告诉用户**："这张素材需要抠图，但本地抠图工具 rembg 还没装。请在你自己的终端运行 `uv tool install --python 3.12 "rembg[cpu,cli]"`，装完告诉我，我再继续。" 同时给出备选："不方便装的话，我可以走图像模型改图去背景，但会重绘、保真度较低；或者你直接给我透明底版本。" **等用户回复后再动**——用户装完先重跑 `--check` 确认；用户选备选则按备选走。
- rembg 要求 Python >=3.11 且 <3.14；系统 Python 不在范围内时，用 `uv` 指定 3.12（命令见上），不要污染系统环境。
- 抠完**必须展示结果并确认**：白底/黑底各看一眼，检查发丝断裂、彩色光晕、半透明衣料是否露底；发丝有问题先加 `-a`（形状），颜色有问题保持默认 `-dc`（颜色），二者可组合；仍不行再试 `-m birefnet-general`（更适合复杂/写实背景，动漫图未必更好）。细节见 `references/asset-prep.md`。
- 确认后记 `--stage cutout --verdict ok`；透明底版本作为第 4–5 步的素材。

**D. 绑定角色的立绘**

`qa/rig-plan.json` 里 `bind: true` 的角色，还需要一张干净立绘（正面或 3/4 站立/半身、高清、透明底、部件边界清楚）作为 B 档原画：

- 用户已有立绘 → 确认路径，记入 `rig-plan.json` 的 `stand`，走 B 档。
- 只有特写/合成图 → 按第 0.5 步征得同意后生成 `<id>-stand-v<n>.png`，走同样的审批循环并记 `--stage character`；明确是"以特写为参考重绘立绘"，不是无损推导。
- 没立绘就进不了 B 档，该角色先留在 A 档帧动画；不要拿特写图硬当立绘去绑。

全部素材确认后，第 4 步写 `brief.md` 时把每个定稿的绝对路径（含 `stand`）一并写进去。

### 第 4 步：立项与风格确认

素材齐了才立项，且必须按 `motion-showreel` 的第 1–3 步走，不能直接跳到动画：

1. **需求确认**：题材、时长、画幅、配乐/音效来源、是否有口播；第 0 步已经确认过的画幅/时长直接引用，不重复问。把第 3 步的定稿素材路径写进 `brief.md`。🛑 等用户确认。
2. **brief.md**：用途、风格、Reel Read、分镜与声音计划。
3. **scaffold + 风格帧**：`sh <M>/scripts/scaffold.sh <project> [--audio synth|tone|layer|file|none]`。把定稿素材复制或链接到 `<project>/assets/` 供动画引用，`qa/` 继续保留原图与审批记录；再按 motion 第 3 步出 3 张风格帧（未定风格时出 3 个方向），展示并等用户选。🛑
4. 风格帧确认后才进入第 5 步。素材或风格要返工，就回第 3 步或本步重来，不要带着未确认的风格做动画。

### 第 5 步：动画，两档并存

**A 档 · 整体效果（看故事、镜头、配乐、节奏）**
先按 motion 第 4 步把 `timeline.js` 的镜头、时长和场景层搭起来，再放角色层；不要只做角色循环而没有分镜。

用定稿素材做分层代码动画，不描矢量、不调模型：把同一张透明底人物复制成多层，每层用 `clip-path` 只露出一个区域（头/发/身/臂/眼），各层在 `render(t)` 里独立做轻微摆动、呼吸、视线与发丝滞后，接缝处用同色补片或重叠避免裂缝。场景素材作为独立层，做推拉、视差与氛围变化。参数写在 `<project>/rig-lite.json`（结构见 `references/tier-a.md`），不写死像素，布局从 `stageSize()` 推导。优点是快、保留精美画风；缺点是动作幅度有限。适合先出整片看整体效果。

眨眼不要重新文生图：用已确认的 `v<n>` 做图生图（`edit.js`），只改眼睛闭合，输出 `<id>-blink-v<n>.png`，同样走确认循环；检查输出是否仍带透明通道，丢了就再抠一次。否则新图的脸和原图对不上，交叉淡入会跳。

**B 档 · 精细微调（只对 `rig-plan.json` 里 `bind: true` 的角色）**
只对第 0.5 步确认绑定的角色做 B 档；其余角色留在 A 档帧动画。绑定名单以 `qa/rig-plan.json` 为准，未经询问不得自作主张绑定或不绑定。

在 A 档能完整播放（工作区粗剪预览）后，对这些角色进入 `svg-live2d`：按它的六图流程拆分与纯矢量重绘，生成分层 SVG，填 `rig.config.js`（锚点、肩膀、颈部、发缕 spine、眨眼/口型/视线时间轴），用 `puppet.js` 试摆、复查遮挡，再渲 MP4/GIF。原画用第 3 步 D 确认的 `stand` 立绘。所有坐标与角度由 LLM 从图上估，**必须看试摆帧并让用户确认后再定稿**。场景不需要进 B 档。适合局部返修和精细动作。

两档可共存：A 档出整体片 → 用户挑角色进 B 档精修 → 把精修角色换回 A 档场景 → 重新走 motion-showreel 导出。`svg-live2d` 已随本 bundle 提供在同级目录（见 `references/tier-b.md`），不再需要询问安装；缺失说明 bundle 不完整，请用户重装。B 档只替换角色层，不改 `timeline.js` 的镜头和时间轴；替换后仍要重新走工作区预览，不能把 B 档的 8 秒循环直接当整片交付。**换层时注意 alpha**：MP4 不带透明通道，优先用 PNG 序列或带 alpha 的 GIF/WebM；只有不透明视频时，先抠底再合成，不要直接叠上去。

### 第 6 步：成片

完全按 `motion-showreel/SKILL.md` 第 5–8 步走：配乐与混音 → 工作区预览（等用户确认导出）→ 导出 → 技术检查与审片 → 交付。motion 第 4 步的“制作”已经由本 Skill 第 5 步替代，不要重复搭一套时间轴。所有人物与场景素材按"用户提供素材"处理，在交付清单里列明来源（模型/本地）、模型名与日期、抠图方式与授权情况。

## 工具速查

```bash
# 三个 Skill 通常并排安装；按你的实际位置替换
S=<anime-story-reel>/scripts
G=<gpt-image-2>/scripts
M=<motion-showreel>

node $S/model-config.js status --json
node $S/model-config.js add --id <id> --kind gateway --base-url <url> --model <name> --api-key-env OPENAI_API_KEY
node $S/model-config.js add --id local --kind local --base-url http://127.0.0.1:8000/v1 --model <name>
node $S/model-config.js use <id>
node $S/model-config.js list
node $S/approval.js <project> next --stage character|scene|cutout|rig --name <id>
node $S/approval.js <project> record --stage character|scene|cutout|rig --name <id> --image <abs> --iteration <n> --verdict ok|redo --note "<反馈>"
node $S/approval.js <project> status --stage character
node $S/remove-bg.js --check                                     # 先检测，缺失时提示用户安装
node $S/remove-bg.js <input> <output> --model isnet-anime        # 动漫人物抠图（默认带 -dc）
node $S/remove-bg.js <input> <output> --model isnet-anime -a     # 发丝被切掉时重估边缘
node $S/remove-bg.js <input> <output> --via-model                 # 无 rembg 时走图像模型，会重绘

node $G/check-mode.js --json
node $G/generate.js --promptfile <file> --image <out> --size 1024x1536 --background transparent --json
node $G/edit.js --image <prev> --prompt "<instruction>" --output <out> --json
```

## 底线

1. 每次模型出图或抠图结果都展示并等确认；未确认不批量生成、不进入下一步。
2. 每片开场必须按第 0.5 步逐个问主要人物是否做立绘 + 绑骨架，写入 `qa/rig-plan.json`；用户可全部/部分/随时增删。不默认全绑，也不默认全不绑。
3. 密钥不进 brief、不进 models.json；只进 `.gateway.env`（已加入 `.gitignore`），不要用 `cat`/日志回显完整密钥。
4. 全部使用本地素材的路径不触发任何模型调用，也不改变 motion-showreel 的确认节点与验收标准；唯一例外是第 0.5/3 步 D 为绑定角色补立绘，须先征得同意。
5. 先立项与风格确认，再动画；风格帧未确认不进入第 5 步。B 档精修后仍要重新走工作区预览，不能用循环片段代替整片验收。
6. 成片的技术检查必须全过；审片结论不能代替用户自己看片。
7. 交付时列清每个人物/场景的来源（模型/本地）、模型名与日期、抠图方式与授权；绑定名单与是否使用 B 档也要写清。
