# A 档：分层代码动画（rig-lite.json）

A 档不重绘、不绑骨，只把已经确认的透明底人物拆成几层，在 `render(t)` 里做幅度很小的持续运动。目标是“看起来在呼吸、在眨眼、在看人”，而不是大幅动作。工程仍然是 motion-showreel 的 `<slug>/`，A 档只多一个 `rig-lite.json` 和对应的 DOM/CSS。

## 分层原则

1. **同一张图复制多层**：每层都是完整的透明 PNG，靠 `clip-path: polygon(...)` 只露出一块。不要真的去切图，否则接缝和抗锯齿很难对齐。
2. **区域之间留 2–6% 重叠**：头/发/身/臂的交界多露一点，摆动时才不会裂开。绘制顺序从后到前：后发 → 身体 → 颈 → 前发 → 脸/眼 → 手臂。
3. **只给需要的层加运动**：呼吸给身体，摆动给发梢，视线给眼睛，手臂只做极小的跟随。层越多越容易穿帮。
4. **坐标用 0–1 归一化**：相对原图宽高，不写死像素；运行时再乘以 `stageSize()`。

## 配置结构

```json
{
  "character": "rin",
  "source": "qa/cutouts/rin-cut.png",
  "blink": "qa/cutouts/rin-blink-cut.png",
  "anchor": { "x": 0.5, "y": 0.86 },
  "layers": [
    {
      "id": "hair-back",
      "clip": [[0.18, 0.0], [0.82, 0.0], [0.9, 0.62], [0.5, 0.72], [0.1, 0.62]],
      "pivot": { "x": 0.5, "y": 0.28 },
      "motion": { "type": "sway", "amp": 0.9, "speed": 0.7, "phase": 0.2 }
    },
    {
      "id": "body",
      "clip": [[0.22, 0.58], [0.78, 0.58], [0.92, 1.0], [0.08, 1.0]],
      "pivot": { "x": 0.5, "y": 0.9 },
      "motion": { "type": "breath", "amp": 0.35, "speed": 0.45, "phase": 0 }
    },
    {
      "id": "face",
      "clip": [[0.28, 0.18], [0.72, 0.18], [0.76, 0.52], [0.24, 0.52]],
      "pivot": { "x": 0.5, "y": 0.3 },
      "motion": { "type": "none" }
    }
  ],
  "blink": { "minInterval": 2.6, "maxInterval": 5.2, "duration": 0.12 },
  "gaze": { "range": 0.012, "speed": 0.22 }
}
```

字段说明：

| 字段 | 含义 |
|---|---|
| `source` / `blink` | 已确认的透明底原图；`blink` 必须是同一角色的图生图闭眼版 |
| `anchor` | 人物触地点，用于把角色放上场景时对齐地面 |
| `layers[].clip` | 归一化多边形，相对于原图；至少 3 个点 |
| `layers[].pivot` | 该层的旋转/缩放中心（归一化） |
| `motion.type` | `sway`（摆动）、`breath`（呼吸）、`none` |
| `motion.amp` | 幅度（度或百分比，按实现约定固定） |
| `motion.speed` | 角速度，弧度/秒的近似比例 |
| `motion.phase` | 相位偏移，让各层不同步 |
| `blink` | 眨眼间隔与交叉淡入时长（秒） |
| `gaze` | 眼睛层整体微位移范围（相对宽度） |

## 实现顺序

1. 读 `rig-lite.json`，按 `layers` 顺序生成层；每层用 CSS `clip-path: polygon(...)`，`transform-origin` 用 `pivot`。
2. `render(t)` 里只算一个 `phase = t * speed * 2π + phase`，按类型给 `rotate/translate/scale`；不要每帧改 `clip-path`。
3. 眨眼用 `blink` 图覆盖眼睛区域做交叉淡入，`duration` 取 0.08–0.14 秒；随机间隔从 `minInterval`–`maxInterval` 取，避免机械节拍。
4. 场景层独立：`push`（缓慢推拉）、`parallax`（随镜头轻微位移）、`grade`（氛围色）都放在场景配置里，不混进人物 `rig-lite.json`。

## 自查

- 在 0、1.5、3 秒各渲一张静帧，检查头/发/身接缝、发梢是否穿过肩膀、眼睛是否被前发挡住。
- 连续看 6–8 秒：呼吸和摆动是否同频、眨眼是否太密或太整齐。
- 把角色放到最终场景尺寸里看一遍，确认 `anchor` 没有悬空或陷进地面。
- 任何一帧明显穿帮，先减少层数或运动幅度，而不是继续加参数。
