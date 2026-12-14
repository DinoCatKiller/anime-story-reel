# Anime Story Reel Skill — Story to Anime Short

> Turn a story into an anime-style motion short: prepare characters and scenes (generated or local), approve every image, make the cast move, then render and QA a final MP4 through `motion-showreel`.

[中文文档](./README.zh-CN.md) · Part of the [Anime Story Reel skill pack](../..)

![Anime Story Reel Skill](./assets/anime-story-reel.webp)

## What it does

`anime-story-reel` is an orchestration skill. It does not reimplement image generation, rigging, or video rendering. It adds the missing production layer between a story and the three skills that already do those jobs:

| Stage | Reuses | What this skill adds |
|---|---|---|
| Characters & scenes | [`gpt-image-2`](../gpt-image-2/README.md) | Source inventory, prompt writing, approval loop, versioning |
| Cutout | local `rembg` | `isnet-anime` workflow, install check, white/black edge review |
| Motion | `motion-showreel` + bundled [`svg-live2d`](../svg-live2d/SKILL.md) | Two tiers: layered image animation, or vector rig refinement |
| Delivery | [`motion-showreel`](../motion-showreel/README.md) | Preview → export → technical QA, plus asset provenance |

The result is an MP4 with editable source, made from a short story rather than a template.

---

## The pipeline

```
0  Inventory     list every character and scene, choose a source for each
0.5 Rig choice   ask per character: make a standee + bind a skeleton? all/partial/add/remove
1  Models        only if something must be generated: gateway / local / host tool
2  Prompts       the user describes freely; the agent writes the image prompt
3  Assets        generate → show → approve → redo; cut out backgrounds; make standees for bound characters
4  Project       motion steps 1–3: requirements → brief → scaffold → style frames
5  Animation     tier A for unbound characters, tier B svg-live2d for bound ones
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

Tier B is optional and only refines a character; the scene stays in tier A. At the start of every film the agent asks you **which characters get a standee and a skeleton**, recorded in `qa/rig-plan.json` — choose all, a subset, or add/remove later. Only characters with `bind: true` enter tier B; the rest use tier A frame animation. The decision criteria and how to change it are in [`references/rig-decision.md`](./references/rig-decision.md).

Both tiers can coexist: render the whole film in A, refine selected characters in B, swap the refined layers back, and preview again.

---

## Requirements

- An agent that can read `SKILL.md` and run Node scripts
- [`gpt-image-2`](../gpt-image-2/README.md) for gateway/local generation (skip it when all assets are local or the host image tool is used)
- [`motion-showreel`](../motion-showreel/README.md) for the project, preview and export
- Bundled: [`svg-live2d`](../svg-live2d/SKILL.md) for tier B (Python + Pillow/NumPy for its scripts)
- Optional: `rembg` with Python 3.11–3.13 for local cutout

Image models can be:

- a gateway (OpenAI-compatible, e.g. the official API or a third-party endpoint),
- a local OpenAI-compatible server (base URL required),
- or the host's own image tool (no script, no key).

Keys never go into `brief.md` or `models.json`. They live in `.gateway.env`, which is git-ignored.

---

## Install and use

Install this skill together with its two required companions. All three live in this repository, so one command is enough; replace `<owner>` with the GitHub account that hosts it:

```bash
# install the whole pack (this skill + gpt-image-2 + motion-showreel)
npx skills add <owner>/anime-story-reel

# or pick them explicitly
npx skills add <owner>/anime-story-reel -s anime-story-reel
npx skills add <owner>/anime-story-reel -s gpt-image-2
npx skills add <owner>/anime-story-reel -s motion-showreel

# tier B refinement ships in this pack
npx skills add <owner>/anime-story-reel -s svg-live2d
```

If your agent does not support the `skills` CLI, clone this repository and copy `skills/*` into your agent's skills directory (for example `.claude/skills/`), keeping the four folders side by side.

Then ask for a story short, for example:

> Turn this story into a 30-second anime short. The girl is a local illustration at `/assets/rin.png`; the rooftop scene should be generated. Warm sunset, gentle piano.

The agent inventories the assets, configures a model if needed, shows every generated image, and waits for approval before moving on.

---

## FAQ

**Do I need an image model if I already have character art?**
No. If every character and scene is a local file, steps 1–2 are skipped and no model is called. Background removal still needs `rembg` (or an explicit model-edit fallback).

**When should a character get a skeleton?**
Every film asks you per character; nothing is assumed. Bind when the character recurs, stays on screen for a long take, moves through a continuous camera, needs full-body acting, multiple expressions or physically swaying hair/clothes. Use frame animation when the film is short, cuts hard, lives in close-ups, or only needs a mouth/eye/hand tweak. Deriving close-ups from a standee only works when the standee is high-resolution and cleanly layered — shot-specific expressions and lighting still look better drawn per shot. See [`references/rig-decision.md`](./references/rig-decision.md).

**Why not generate the whole story as video directly?**
Image models give better character design and composition per shot; video models drift in identity and detail. This skill uses stills for the look and code animation for controlled motion.

**Can I use a local model?**
Yes. `model-config.js add --kind local` requires an explicit `--base-url`; it will not silently point at the OpenAI cloud.

**Does tier B need a separate install?**
No. `svg-live2d` is bundled alongside this skill. Only its Python scripts need Python with Pillow/NumPy; if the folder is missing, reinstall this pack.

**Where are approvals stored?**
In `<project>/qa/approvals.jsonl`, one JSON line per verdict, with stage, name, image path, iteration and feedback.

---

## License

MIT
