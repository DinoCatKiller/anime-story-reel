#!/usr/bin/env node
// Background removal for local character assets.
// Preferred: local rembg with the anime-specific isnet-anime model (no redraw, no upload).
// Fallback: gpt-image-2 edit.js (model based, may redraw — opt in with --via-model).
import process from "node:process";
import path from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const INSTALL_HINT =
  'uv tool install --python 3.12 "rembg[cpu,cli]"';

function help() {
  console.log(`Usage:
  node remove-bg.js --check
  node remove-bg.js <input> <output> [--model isnet-anime] [-a|--alpha-matting] [--no-dc] [--via-model]

Options:
  --check            check whether rembg is available; prints JSON, exits 0 either way
  --model <name>     rembg model (default: isnet-anime; anime illustrations)
  -a, --alpha-matting  refine mask shape, slower; use when hair edges are cut off
  --no-dc            skip colour decontamination (default is on)
  --via-model        fallback to gpt-image-2 edit.js; redraws the subject, lower fidelity
  -h, --help         show this help

Default edge handling is -dc (colour decontamination): removes colour halos without
changing the mask shape. -a and -dc can be combined: fix the mask first, then clean
the edge colour. Output is always a PNG with alpha.`);
}

function parse(argv) {
  const f = { pos: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "-a" || a === "--alpha-matting") f.alpha = true;
    else if (a === "--no-dc") f.noDc = true;
    else if (a === "--via-model") f.viaModel = true;
    else if (a === "--check") f.check = true;
    else if (a === "-h" || a === "--help") f.help = true;
    else if (a === "--model") {
      f.model = argv[++i];
      if (!f.model) throw new Error("Missing value for --model");
    } else if (a.startsWith("--")) throw new Error(`Unknown option: ${a}`);
    else f.pos.push(a);
  }
  return f;
}

function viaModel(input, output) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Sibling layout: skills/anime-story-reel/scripts -> skills/gpt-image-2/scripts/edit.js
  const edit = path.resolve(here, "../../gpt-image-2/scripts/edit.js");
  if (!existsSync(edit)) {
    console.error(
      `✗ 找不到 ${edit}\n` +
        "  --via-model 需要同时安装 gpt-image-2，并与 anime-story-reel 并排放在同一个 skills 目录。\n" +
        "  继续用本地抠图请安装 rembg；或直接提供透明底人物素材。",
    );
    process.exit(2);
  }
  const prompt =
    "Remove the background completely. Keep the subject pixel-faithful: do not redraw, " +
    "do not change colours, shapes, lines or details. Produce a transparent background.";
  const r = spawnSync(process.execPath, [edit, "--image", input, "--prompt", prompt, "--output", output, "--background", "transparent", "--json"], {
    encoding: "utf8",
  });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exit(r.status ?? 1);
}

function main() {
  const f = parse(process.argv.slice(2));
  if (f.help) {
    help();
    return;
  }
  if (f.check) {
    const probe = spawnSync("rembg", ["--help"], { encoding: "utf8" });
    const available = !probe.error && probe.status === 0;
    console.log(
      JSON.stringify(
        {
          available,
          model: "isnet-anime",
          installCommand: INSTALL_HINT,
          note: available
            ? "rembg 可用，可直接抠图。"
            : "rembg 不可用。需要抠图时先提示用户安装，不要擅自安装；用户装好后重跑 --check。",
        },
        null,
        2,
      ),
    );
    return;
  }
  const [input, output] = f.pos;
  if (!input || !output) {
    help();
    process.exit(1);
  }
  // qa/cutouts/ may not exist yet on a fresh project; create it before either
  // rembg or the model fallback tries to write the result.
  mkdirSync(path.dirname(path.resolve(output)), { recursive: true });

  if (f.viaModel) {
    viaModel(input, output);
    return;
  }

  const args = ["i", "-m", f.model || "isnet-anime"];
  if (f.alpha) args.push("-a");
  if (!f.noDc) args.push("-dc");
  args.push(input, output);

  const r = spawnSync("rembg", args, { encoding: "utf8" });
  if (r.error?.code === "ENOENT") {
    console.error(
      "rembg 未安装。rembg 要求 Python >=3.11 且 <3.14；\n" +
        "若系统 Python 不在这个范围，推荐用 uv 指定 3.12 安装，不污染系统环境：\n" +
        `  ${INSTALL_HINT}\n` +
        "装好后重跑本命令；临时替代：加 --via-model 走图像模型改图（会重绘，保真度较低）。",
    );
    process.exit(1);
  }
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exit(r.status ?? 1);
}

main();
