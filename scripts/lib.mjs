// Shared helpers for the scripts: where Team Game Box is, where keys are stored.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const SECRET_FILE = ".tgb/secret.json";
export const ENV_FILE = ".env.local";

/** Read KEY=value lines from .env.local. */
export function readEnv() {
  if (!existsSync(ENV_FILE)) return {};
  const env = {};
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

export function tgbUrl() {
  return (process.env.TGB_URL || readEnv().VITE_TGB_URL || "https://tgb.kovalev.app").replace(/\/+$/, "");
}

/** The secret key: only on your machine, never in the browser or in git. */
export function readSecret() {
  if (!existsSync(SECRET_FILE)) {
    throw new Error(`No ${SECRET_FILE}. Run "pnpm register" first.`);
  }
  return JSON.parse(readFileSync(SECRET_FILE, "utf8"));
}

export function writeSecret(data) {
  mkdirSync(".tgb", { recursive: true });
  writeFileSync(SECRET_FILE, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
}

/** Call the Team Game Box API. Throws with the server's message on errors. */
export async function api(path, { method = "GET", key, body } = {}) {
  const headers = {};
  if (key) headers.authorization = `Bearer ${key}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(tgbUrl() + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${data?.error ?? response.status}: ${data?.message ?? "request failed"}`);
  return data;
}
