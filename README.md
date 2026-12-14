# Anime Story Reel — Skill Pack

> Three agent skills that turn a written story into an anime-style motion short: prepare characters and scenes, approve every image, make the cast move, then render and QA an MP4.

[中文文档](./README.zh-CN.md)

![Anime Story Reel](./dist/imgs/covers/anime-story-reel.webp)

## What's inside

| Skill | Role | Needed |
|---|---|---|
| [`anime-story-reel`](./skills/anime-story-reel/README.md) | Entry point. Inventories assets, configures the image model, runs the approval loop, picks an animation tier, and drives the whole pipeline | Always |
| [`gpt-image-2`](./skills/gpt-image-2/README.md) | Text-to-image and image-to-image through a gateway, a local OpenAI-compatible server, or the host's own image tool | When any character or scene is generated |
| [`motion-showreel`](./skills/motion-showreel/README.md) | Project scaffold, style frames, code animation, preview, export and technical QA | Always |
| [`svg-live2d`](./skills/svg-live2d/SKILL.md) | Tier B vector rigging: split a standee into editable layers, bind it, test poses and export MP4/GIF | When tier B is used |

[`svg-live2d`](./skills/svg-live2d/SKILL.md) is **bundled** at `skills/svg-live2d/`. Tier B needs no separate install; its Python scripts only need Python with Pillow/NumPy.

## How they fit together

```
story
  └─ anime-story-reel      inventory → rig choice → model setup → prompts → image approval
       ├─ gpt-image-2      generate / edit characters and scenes
       ├─ rembg (local)    cut out background characters
       ├─ motion-showreel  scaffold → style frames → timeline → preview → MP4
       └─ svg-live2d       bundled tier B rig refinement
```

`anime-story-reel` does not reimplement image generation or rendering. It adds the production layer between a story and the two skills that do those jobs, plus the rule that matters most here: **every model-generated image and every cutout is shown to you and waits for approval before the pipeline continues.**

The full workflow, hard rules and QA gates live in [`skills/anime-story-reel/SKILL.md`](./skills/anime-story-reel/SKILL.md).

## Requirements

- Node.js 18+ and `ffmpeg` (for `motion-showreel` rendering)
- An image model for any generated asset:
  - a gateway (OpenAI-compatible, official API or third-party), or
  - a local OpenAI-compatible server (explicit base URL required), or
  - the host agent's own image tool
- Optional: `rembg` with Python 3.11–3.13 for local cutout
- Bundled: `svg-live2d` for tier B (its Python scripts need Python with Pillow/NumPy)

If every character and scene is a local file, no image model is needed — except when you choose to bind a character that has no standee; that standee is generated with the image model only after you approve it.

## Install

`skills` CLI, all three at once (recommended):

```bash
npx skills add <owner>/anime-story-reel
```

Pick them individually:

```bash
npx skills add <owner>/anime-story-reel -s anime-story-reel
npx skills add <owner>/anime-story-reel -s gpt-image-2
npx skills add <owner>/anime-story-reel -s motion-showreel
```

Manual install — clone and copy the skill folders so they stay **siblings**:

```bash
git clone https://github.com/<owner>/anime-story-reel.git
cp -r anime-story-reel/skills/* ~/.skills/          # or .claude/skills/, etc.
```

> **Keep the layout.** `anime-story-reel` resolves `gpt-image-2` and `motion-showreel` as sibling skill folders (`../gpt-image-2`, `../motion-showreel`). Installing it alone works for local-only assets, but generation and rendering will stop with a clear message instead of guessing a path.

Then ask for a story short:

> Turn this story into a 30-second anime short. The girl is a local illustration at `/assets/rin.png`; the rooftop scene should be generated. Warm sunset, gentle piano.

## Notes

- API keys go into `.gateway.env`, which is git-ignored. They are never written into `brief.md`, `models.json` or chat.
- Generated images and cutouts are versioned as `v1`, `v2`, … in `<project>/qa/approvals.jsonl`.
- `svg-live2d` ships in this pack; tier B no longer stops to ask for installation.
- Tier B is opt-in per character: every film asks which characters get a standee and a skeleton, records it in `qa/rig-plan.json`, and lets you add or remove later. See [`skills/anime-story-reel/references/rig-decision.md`](./skills/anime-story-reel/references/rig-decision.md).
- `npx skills add` supports a pinned tag URL for reproducible installs, same as any other skill repo.

## Attribution

`gpt-image-2` and `motion-showreel` are vendored from [Garden Skills](https://github.com/ConardLi/garden-skills) (MIT) so the pack is self-contained. `anime-story-reel` is the entry skill for the pack. Upstream fixes should go back to Garden Skills; this repository tracks the versions copied here.

## License

MIT
