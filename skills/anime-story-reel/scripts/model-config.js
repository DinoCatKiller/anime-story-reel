#!/usr/bin/env node
// Model registry for anime-story-reel. Stores non-secret model descriptors only.
// Secrets stay in the env chain (.gateway.env in cwd, ~/.gateway.env, process.env).
import process from "node:process";
import { homedir } from "node:os";
import path from "node:path";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";

const CONFIG_PATH = path.join(homedir(), ".anime-story-reel", "models.json");
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-image-2";
const DEFAULT_KEY_ENV = "OPENAI_API_KEY";

function help() {
  console.log(`Usage:
  node model-config.js status [--json]
  node model-config.js list
  node model-config.js add --id <id> --kind <gateway|local|host> [--base-url <url>] [--model <name>] [--api-key-env <ENV_NAME>]
    gateway: defaults to https://api.openai.com/v1 + gpt-image-2
    local:   --base-url is required (e.g. http://127.0.0.1:8000/v1)
    host:    no base-url or model; prompts go to the host image tool
  node model-config.js use <id>
  node model-config.js remove <id>

Config: ${CONFIG_PATH}
Keys are never stored in the config. Put the key value in .gateway.env or process.env.`);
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

async function readConfig() {
  try {
    const cfg = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
    if (!Array.isArray(cfg.models)) throw new Error("bad config");
    return cfg;
  } catch {
    return { version: 1, active: null, models: [] };
  }
}

async function writeConfig(cfg) {
  await mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await writeFile(CONFIG_PATH, `${JSON.stringify(cfg, null, 2)}\n`);
}

async function readEnvFile(filePath) {
  const out = {};
  try {
    const text = await readFile(filePath, "utf8");
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const pivot = t.indexOf("=");
      if (pivot === -1) continue;
      const key = t.slice(0, pivot).trim();
      let value = t.slice(pivot + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      out[key] = value;
    }
  } catch {
    // file absent or unreadable: treat as empty
  }
  return out;
}

async function upsertEnv(pairs) {
  const envPath = path.join(process.cwd(), ".gateway.env");
  let text = "";
  try {
    text = await readFile(envPath, "utf8");
  } catch {
    // create on first write
  }
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  for (const [key, value] of Object.entries(pairs)) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^\\s*${escaped}=`);
    const at = lines.findIndex((l) => re.test(l));
    const line = `${key}=${value}`;
    if (at >= 0) lines[at] = line;
    else lines.push(line);
  }
  await writeFile(envPath, `${lines.join("\n")}\n`, { mode: 0o600 });
  // writeFile's mode only applies on creation; tighten an existing file too.
  await chmod(envPath, 0o600);
}

function resolveKeyEnv(model, cfg) {
  return model?.apiKeyEnv || DEFAULT_KEY_ENV;
}

async function status(asJson) {
  const cfg = await readConfig();
  // Mirror gpt-image-2's ambient env chain so `status` does not report a key
  // as missing when generation would actually find it.
  const env = {
    ...(await readEnvFile(path.join(homedir(), ".gateway.env"))),
    ...(await readEnvFile(path.join(process.cwd(), ".gateway.env"))),
    ...(await readEnvFile(path.join(process.cwd(), ".env"))),
  };
  const active = cfg.models.find((m) => m.id === cfg.active) || null;
  const keyEnv = resolveKeyEnv(active, cfg);
  // gpt-image-2 gates script mode on a non-empty OPENAI_API_KEY, so both
  // gateway and local entries need an env value: gateway needs the real key,
  // local servers usually accept a placeholder such as "local". Host mode
  // delegates image generation to the host tool and needs no key at all.
  const keyRequired = active?.kind === "gateway" || active?.kind === "local";
  const result = {
    // A registry with no resolvable active item is not usable: report it as
    // unconfigured so the agent runs `use`, instead of assuming it is ready.
    configured: Boolean(active),
    count: cfg.models.length,
    active: cfg.active,
    mode: active ? active.kind : "none",
    baseUrl: active?.baseUrl || null,
    model: active?.model || null,
    keyEnv,
    keyRequired,
    keyPresent: Boolean(process.env[keyEnv] || env[keyEnv]),
    configPath: CONFIG_PATH,
  };
  if (active?.kind === "host") result.hostMode = true;
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  for (const [k, v] of Object.entries(result)) console.log(`${k}: ${v}`);
  if (!result.configured) {
    console.log("\n首次使用：让用户选 本地 / 网关 / 宿主工具，再 add + use。");
  }
}

async function add(flags) {
  const id = flags.id;
  const kind = flags.kind;
  if (!id || !["gateway", "local", "host"].includes(kind)) {
    console.error("需要 --id 和 --kind gateway|local|host");
    process.exit(1);
  }
  if (kind === "local" && typeof flags["base-url"] !== "string") {
    console.error("本地模型必须提供 --base-url，例如 http://127.0.0.1:8000/v1（不要默认指向 OpenAI 云端）。");
    process.exit(1);
  }
  const cfg = await readConfig();
  const entry = {
    id,
    kind,
    baseUrl:
      typeof flags["base-url"] === "string"
        ? flags["base-url"]
        : kind === "host"
          ? null
          : DEFAULT_BASE_URL,
    model: typeof flags.model === "string" ? flags.model : kind === "host" ? null : DEFAULT_MODEL,
    apiKeyEnv: typeof flags["api-key-env"] === "string" ? flags["api-key-env"] : DEFAULT_KEY_ENV,
  };
  const at = cfg.models.findIndex((m) => m.id === id);
  if (at >= 0) cfg.models[at] = entry;
  else cfg.models.push(entry);
  if (!cfg.active) cfg.active = id;
  await writeConfig(cfg);
  console.log(`已添加 ${id} (${kind})，现有 ${cfg.models.length} 个。用 use ${id} 启用。`);
}

async function use(id) {
  if (!id) {
    console.error("需要模型 id：node model-config.js use <id>");
    process.exit(1);
  }
  const cfg = await readConfig();
  const model = cfg.models.find((m) => m.id === id);
  if (!model) {
    console.error(`未找到模型 ${id}，先用 add 添加。`);
    process.exit(1);
  }
  cfg.active = id;
  await writeConfig(cfg);
  if (model.kind === "host") {
    await upsertEnv({ ENABLE_GARDEN_IMAGEGEN: "0" });
    console.log(`已启用 ${id}（宿主工具）。不调 gpt-image-2 脚本，直接把 prompt 交给宿主图像工具。`);
    return;
  }
  await upsertEnv({
    ENABLE_GARDEN_IMAGEGEN: "1",
    OPENAI_BASE_URL: model.baseUrl || DEFAULT_BASE_URL,
    OPENAI_IMAGE_MODEL: model.model || DEFAULT_MODEL,
  });
  console.log(
    `已启用 ${id} (${model.kind})。密钥环境变量 ${model.apiKeyEnv}：写入 .gateway.env，不要写进 brief.md。\n` +
      "本地服务若不校验 key，也要写一个占位值（例如 OPENAI_API_KEY=local），因为 gpt-image-2 以 key 是否存在判断模式 A。",
  );
}

async function remove(id) {
  if (!id) {
    console.error("需要模型 id：node model-config.js remove <id>");
    process.exit(1);
  }
  const cfg = await readConfig();
  cfg.models = cfg.models.filter((m) => m.id !== id);
  if (cfg.active === id) cfg.active = cfg.models[0]?.id || null;
  await writeConfig(cfg);
  console.log(`已移除 ${id}。`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "--help" || cmd === "-h") {
    help();
    return;
  }
  const flags = parseFlags(rest);
  if (cmd === "status") await status(flags.json === true || flags.json === "true");
  else if (cmd === "list") {
    const cfg = await readConfig();
    if (!cfg.models.length) console.log("(no models configured)");
    for (const m of cfg.models) {
      console.log(`${m.id === cfg.active ? "*" : " "} ${m.id}\t${m.kind}\t${m.baseUrl || "-"}\t${m.model || "-"}`);
    }
  } else if (cmd === "add") await add(flags);
  else if (cmd === "use") await use(flags.pos?.[0]);
  else if (cmd === "remove") await remove(flags.pos?.[0]);
  else {
    help();
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
