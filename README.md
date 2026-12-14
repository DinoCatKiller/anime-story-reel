# Anime Story Reel Skill — Story to Anime Short

> Turn a story into an anime-style motion short: prepare characters and scenes (generated or local), approve every image, make the cast move, then render and QA a final MP4 through `motion-showreel`.

[中文文档](./README.zh-CN.md) · Part of [Garden Skills](https://github.com/ConardLi/garden-skills)

![Anime Story Reel Skill](./assets/anime-story-reel.webp)

## What it does

`anime-story-reel` is an orchestration skill. It does not reimplement image generation, rigging, or video rendering. It adds the missing production layer between a story and the three skills that already do those jobs:

| Stage | Reuses | What this skill adds |
|---|---|---|
| Characters & scenes | [`gpt-image-2`](https://github.com/ConardLi/garden-skills/tree/main/skills/gpt-image-2) | Source inventory, prompt writing, approval loop, versioning |
| Cutout | local `rembg` | `isnet-anime` workflow, install check, white/black edge review |
| Motion | `motion-showreel` + optional [`svg-live2d`](https://github.com/YYY-ZSJ/svg-live2d) | Two tiers: layered image animation, or vector rig refinement |
| Delivery | [`motion-showreel`](https://github.com/ConardLi/garden-skills/tree/main/skills/motion-showreel) | Preview → export → technical QA, plus asset provenance |

The result is an MP4 with editable source, made from a short story rather than a template.

---

## The pipeline

```
0  Inventory     list every character and scene, choose a source for each
1  Models        only if something must be generated: gateway / local / host tool
2  Prompts       the user describes freely; the agent writes the image prompt
3  Assets        generate → show → approve → redo; cut out background characters
4  Project       motion steps 1–3: requirements → brief → scaffold → style frames
5  Animation     tier A layered animation, tier B svg-live2d refinement
6  Finish        motion steps 5–8: sound → workspace preview → export → QA
```

Sources can be mixed per item: a local character illustration against a generated scene is a valid project. If every asset is local, the model configuration and generation steps are skipped entirely.

---

## Hard rules

**Every model-generated image and every cutout is shown to the user and waits for explicit approval.** There is no batch generation, and no jumping ahead to animation or export. A redo request becomes a new version (`v2`, `v3`, …), recorded in `qa/approvals.jsonl` with the feedback.

Local assets supplied by the user are not model output, so they do not go through the satisfaction loop. Once they are edited or cut out, the result does.

This is deliberately slower than "generate ten variations and pick one". It keeps the user in control of character identity, which matters more here than raw throughput.

---

## Two animation tiers

### Tier A — layered image animation

The approved transparent character is duplicated into layers (back hair, body, face, eyes, arms). Each layer reveals one region with `clip-path`, and `render(t)` applies small breathing, sway, gaze and hair-lag offsets. A matching closed-eye image, produced by editing the approved version, drives the blink.

- Fast, preserves the original illustration style
- Limited motion range
- Good for a first full cut and for scenes that only need subtle life

Configuration lives in `rig-lite.json`; the schema and self-check list are in [`references/tier-a.md`](./references/tier-a.md).

### Tier B — vector rig refinement

When one character needs more expressive motion, the approved image is passed to `svg-live2d`: six-view split, vector redraw, `rig.config.js` anchors and timelines, test poses, occlusion review. Coordinates are estimated from the image, so the test-pose frames must be shown and approved before the final render.

Tier B is optional and only refines a character; the scene stays in tier A. Both tiers can coexist: render the whole film in A, refine selected characters in B, swap the refined layers back, and preview again.

---

## Requirements

- An agent that can read `SKILL.md` and run Node scripts
- [`gpt-image-2`](https://github.com/ConardLi/garden-skills/tree/main/skills/gpt-image-2) for gateway/local generation (skip it when all assets are local or the host image tool is used)
- [`motion-showreel`](https://github.com/ConardLi/garden-skills/tree/main/skills/motion-showreel) for the project, preview and export
- Optional: [`svg-live2d`](https://github.com/YYY-ZSJ/svg-live2d) for tier B
- Optional: `rembg` with Python 3.11–3.13 for local cutout

Image models can be:

- a gateway (OpenAI-compatible, e.g. the official API or a third-party endpoint),
- a local OpenAI-compatible server (base URL required),
- or the host's own image tool (no script, no key).

Keys never go into `brief.md` or `models.json`. They live in `.gateway.env`, which is git-ignored.

---

## Install and use

Install this skill together with its two required companions. Replace `<owner>` with the GitHub account that hosts this repository:

```bash
# this skill
npx skills add <owner>/anime-story-reel

# required companions, from the Garden Skills collection
npx skills add ConardLi/garden-skills -s gpt-image-2
npx skills add ConardLi/garden-skills -s motion-showreel

# optional: tier B refinement
# https://github.com/YYY-ZSJ/svg-live2d
```

If your agent does not support the `skills` CLI, clone this repository and copy the folder into your agent's skills directory (for example `.claude/skills/anime-story-reel/`).

Then ask for a story short, for example:

> Turn this story into a 30-second anime short. The girl is a local illustration at `/assets/rin.png`; the rooftop scene should be generated. Warm sunset, gentle piano.

The agent inventories the assets, configures a model if needed, shows every generated image, and waits for approval before moving on.

---

## FAQ

**Do I need an image model if I already have character art?**
No. If every character and scene is a local file, steps 1–2 are skipped and no model is called. Background removal still needs `rembg` (or an explicit model-edit fallback).

**Why not generate the whole story as video directly?**
Image models give better character design and composition per shot; video models drift in identity and detail. This skill uses stills for the look and code animation for controlled motion.

**Can I use a local model?**
Yes. `model-config.js add --kind local` requires an explicit `--base-url`; it will not silently point at the OpenAI cloud.

**What if `svg-live2d` is missing?**
Tier B stops and asks. It never downloads or copies that repository without permission.

**Where are approvals stored?**
In `<project>/qa/approvals.jsonl`, one JSON line per verdict, with stage, name, image path, iteration and feedback.

---

## License

MIT
