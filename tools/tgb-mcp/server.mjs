#!/usr/bin/env node
// TGB MCP server: helps an AI agent (Claude Code, Codex, ...) build a game on TGB.
// No dependencies: MCP over stdio is JSON-RPC 2.0, one JSON message per line.
//
// Tools:
//   tgb_docs                — TGB docs: SDK, API, game patterns
//   tgb_game_info           — this game's settings and platform limits
//   tgb_check_state         — will this state fit the limits? what to change?
//   tgb_inspect_room        — what is in a live room right now
//   tgb_set_allowed_origins — allow your production site (uses the secret key)
//
// Run by the agent via .mcp.json (Claude Code) or .codex/config.toml (Codex).

import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const PROJECT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const VERSION = "0.1.0";

// ---------- project settings ----------

function readEnv() {
  const file = join(PROJECT, ".env.local");
  if (!existsSync(file)) return {};
  const env = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

function settings() {
  const env = readEnv();
  const secretFile = join(PROJECT, ".tgb", "secret.json");
  const secret = existsSync(secretFile) ? JSON.parse(readFileSync(secretFile, "utf8")) : null;
  return {
    url: (env.VITE_TGB_URL || "https://tgb.kovalev.app").replace(/\/+$/, ""),
    publicKey: env.VITE_TGB_KEY || null,
    secretKey: secret?.secret_key || null,
  };
}

async function api(path, { method = "GET", key, body } = {}) {
  const { url } = settings();
  const headers = {};
  if (key) headers.authorization = `Bearer ${key}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${data?.error ?? response.status}: ${data?.message ?? "request failed"}`);
  return data;
}

function requireKey(kind) {
  const s = settings();
  const key = kind === "secret" ? s.secretKey : s.publicKey;
  if (!key) throw new Error(`No ${kind} key in this project. Run "pnpm register" first.`);
  return key;
}

const sizeKb = (value) => Math.round((Buffer.byteLength(JSON.stringify(value)) / 1024) * 10) / 10;

// ---------- tools ----------

const TOOLS = [
  {
    name: "tgb_docs",
    description:
      "Read TGB documentation. topic: 'sdk' (how to use the JS SDK: players, rooms, state, messages, events), 'api' (HTTP and WebSocket API, error codes, limits), 'patterns' (how to structure a TGB game: host-authoritative rules, state design, host changes, testing). Read 'patterns' before designing a game.",
    inputSchema: {
      type: "object",
      properties: { topic: { type: "string", enum: ["sdk", "api", "patterns"] } },
      required: ["topic"],
    },
    async run({ topic }) {
      if (topic === "patterns") return readFileSync(join(PROJECT, "AGENTS.md"), "utf8");
      const response = await fetch(`${settings().url}/docs/${topic}.en.md`);
      if (!response.ok) throw new Error(`cannot load docs: ${response.status}`);
      return response.text();
    },
  },
  {
    name: "tgb_game_info",
    description:
      "This game's TGB settings: name, room mode, scopes, allowed sites and the platform LIMITS (requests per minute, rooms, players per room, max room state size). Check limits before designing state or traffic.",
    inputSchema: { type: "object", properties: {} },
    async run() {
      const answer = await api("/v1/games/me", { key: requireKey("public") });
      const { game } = answer;
      return JSON.stringify(
        {
          id: game.id,
          name: game.name,
          room_mode: game.features.rooms ?? null,
          public_key_scopes: answer.scopes,
          allowed_origins: game.allowed_origins.length ? game.allowed_origins : "any site",
          limits: {
            ...game.limits,
            websocket_messages_per_second_per_connection: 300,
            host_timeout_seconds_default: 60,
            empty_room_deleted_after_minutes: 30,
          },
        },
        null,
        2,
      );
    },
  },
  {
    name: "tgb_check_state",
    description:
      "Check a room state object against TGB limits before using it. Pass a realistic worst-case example (largest game, most players, latest round). Reports total size vs the limit, the largest fields, and arrays that grow and should become keyed objects (updateState sends whole arrays).",
    inputSchema: {
      type: "object",
      properties: { state: { type: "object", description: "Example room state, as JSON" } },
      required: ["state"],
    },
    async run({ state }) {
      let limitKb = 2048;
      try {
        const { game } = await api("/v1/games/me", { key: requireKey("public") });
        limitKb = game.limits.max_room_state_kb;
      } catch {
        // no key yet: use the default server-mode limit
      }
      const total = sizeKb(state);
      const lines = [`Total: ${total} KB of ${limitKb} KB (${Math.round((total / limitKb) * 100)}%).`];
      if (total > limitKb) lines.push("TOO BIG: the server will reject this state (state_too_large).");
      else if (total > limitKb * 0.5) lines.push("Over half the limit: make sure it cannot grow further during a game.");

      const fields = Object.entries(state)
        .map(([key, value]) => [key, sizeKb(value)])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      lines.push("Largest fields: " + fields.map(([k, kb]) => `${k} ${kb} KB`).join(", "));

      const growing = [];
      const walk = (value, path) => {
        if (Array.isArray(value)) {
          if (value.length > 20) growing.push(`${path} (${value.length} items)`);
          value.forEach((item, i) => typeof item === "object" && item && walk(item, `${path}[${i}]`));
        } else if (value && typeof value === "object") {
          for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
        }
      };
      walk(state, "");
      if (growing.length) {
        lines.push(
          "Long arrays (each update resends the whole array; use objects with keys, e.g. {\"0\": ..., \"1\": ...}): " +
            growing.slice(0, 10).join(", "),
        );
      }
      return lines.join("\n");
    },
  },
  {
    name: "tgb_inspect_room",
    description:
      "Show what is in a live TGB room: players (online or not), host, state version, state size and the state itself. Use it to debug a running game by its 4-letter code.",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string", description: "4-letter room code" } },
      required: ["code"],
    },
    async run({ code }) {
      const room = await api(`/v1/rooms/${encodeURIComponent(code.toUpperCase())}`, { key: requireKey("public") });
      return JSON.stringify({ ...room, state_size_kb: sizeKb(room.state) }, null, 2);
    },
  },
  {
    name: "tgb_set_allowed_origins",
    description:
      "Add or remove sites allowed to use this game's public key (for example the Vercel URL after deploying). Uses the secret key from .tgb/secret.json; the key never leaves this machine.",
    inputSchema: {
      type: "object",
      properties: {
        add: { type: "array", items: { type: "string" }, description: "Sites like https://my-game.vercel.app" },
        remove: { type: "array", items: { type: "string" } },
      },
    },
    async run({ add = [], remove = [] }) {
      const key = requireKey("secret");
      const { game } = await api("/v1/games/me", { key });
      const clean = (site) => site.replace(/\/+$/, "");
      let origins = game.allowed_origins.filter((o) => !remove.map(clean).includes(o));
      origins = [...new Set([...origins, ...add.map(clean)])];
      const updated = await api("/v1/games/me", { method: "PATCH", key, body: { allowed_origins: origins } });
      return `Allowed sites: ${updated.allowed_origins.join(", ") || "any site"}`;
    },
  },
];

// ---------- MCP over stdio ----------

function reply(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
}

function fail(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n");
}

async function handle(message) {
  const { id, method, params } = message;
  if (id === undefined) return; // notifications (e.g. notifications/initialized) need no answer

  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "tgb", version: VERSION },
        instructions:
          "Tools for building a multiplayer game on TGB (Team Game Box). Read tgb_docs topic 'patterns' first, check limits with tgb_game_info, validate state designs with tgb_check_state.",
      });
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return fail(id, -32602, `unknown tool: ${params?.name}`);
      try {
        const text = await tool.run(params.arguments ?? {});
        return reply(id, { content: [{ type: "text", text }] });
      } catch (error) {
        return reply(id, { content: [{ type: "text", text: String(error.message ?? error) }], isError: true });
      }
    }
    default:
      return fail(id, -32601, `method not found: ${method}`);
  }
}

const lines = createInterface({ input: process.stdin });
lines.on("line", (line) => {
  if (!line.trim()) return;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return fail(null, -32700, "parse error");
  }
  handle(message).catch((error) => fail(message.id ?? null, -32603, String(error)));
});
