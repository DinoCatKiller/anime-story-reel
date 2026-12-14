#!/usr/bin/env node
// Append-only approval log for model-generated images. One JSON line per verdict.
import process from "node:process";
import path from "node:path";
import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";

function help() {
  console.log(`Usage:
  node approval.js <project> next   --stage <character|scene|cutout|rig> --name <id>
  node approval.js <project> record --stage <character|scene|cutout|rig> --name <id> --image <abs> --iteration <n> --verdict ok|redo [--note "<feedback>"]
  node approval.js <project> status [--stage <s>] [--name <id>]

Log: <project>/qa/approvals.jsonl`);
}

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      (flags.pos ??= []).push(a);
    }
  }
  return flags;
}

const logPath = (project) => path.join(project, "qa", "approvals.jsonl");

async function readLog(project) {
  try {
    const text = await readFile(logPath(project), "utf8");
    return text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

async function main() {
  const [project, cmd, ...rest] = process.argv.slice(2);
  if (!project || !cmd || cmd === "--help" || cmd === "-h") {
    help();
    return;
  }
  const flags = parseFlags(rest);

  if (cmd === "next") {
    if (!flags.stage || !flags.name) {
      console.error("next 需要 --stage 和 --name");
      process.exit(1);
    }
    const records = await readLog(project);
    // Use the highest iteration actually recorded, not the record count:
    // a verdict can be re-recorded for the same image (e.g. redo → ok), and
    // counting lines would skip a version number and leave a confusing gap.
    const used = records
      .filter((r) => r.stage === flags.stage && r.name === flags.name)
      .reduce((max, r) => Math.max(max, Number(r.iteration) || 0), 0);
    console.log(String(used + 1));
    return;
  }

  if (cmd === "record") {
    const missing = ["stage", "name", "image", "iteration", "verdict"].filter((k) => !flags[k]);
    if (missing.length || !["ok", "redo"].includes(flags.verdict)) {
      console.error(`record 需要 ${missing.join(", ")}，verdict 只能是 ok|redo`);
      process.exit(1);
    }
    const iteration = Number(flags.iteration);
    if (!Number.isInteger(iteration) || iteration < 1) {
      console.error("--iteration 必须是正整数。");
      process.exit(1);
    }
    const record = {
      ts: new Date().toISOString(),
      stage: flags.stage,
      name: flags.name,
      image: flags.image,
      iteration,
      verdict: flags.verdict,
      note: typeof flags.note === "string" ? flags.note : "",
    };
    await mkdir(path.dirname(logPath(project)), { recursive: true });
    await appendFile(logPath(project), `${JSON.stringify(record)}\n`);
    console.log("ok");
    return;
  }

  if (cmd === "status") {
    const records = (await readLog(project)).filter(
      (r) => (!flags.stage || r.stage === flags.stage) && (!flags.name || r.name === flags.name),
    );
    const last = new Map();
    for (const r of records) last.set(`${r.stage}/${r.name}`, r);
    if (!last.size) {
      console.log("(no approval records)");
      return;
    }
    for (const [key, r] of last) {
      console.log(`${key}\tv${r.iteration}\t${r.verdict}\t${r.image}\t${r.note || ""}`);
    }
    return;
  }

  help();
  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
