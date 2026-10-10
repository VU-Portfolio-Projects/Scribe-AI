import { claudeEngine } from "./claude-engine";
import { demoEngine } from "./demo-engine";
import type { Engine } from "./types";

/** Claude when an API key is configured, otherwise the demo engine. Decided per request so a key can be added without a rebuild. */
export function pickEngine(): Engine {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return key ? claudeEngine(key) : demoEngine;
}

export const engineMode = (): "demo" | "claude" => (process.env.ANTHROPIC_API_KEY?.trim() ? "claude" : "demo");
