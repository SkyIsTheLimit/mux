import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { InternalPlugin } from "@mux/plugins/api";

import type { InstalledPlugin } from "@mux/plugins/files";
import { createInstalledPluginRuntime } from "@mux/plugins/runtime";
import { muxCorePlugin } from "./registry.ts";

export function pluginFolder() {
  return join(
    process.env.MUX_STATE_DIR ?? (process.env.MUX_HUB_STATE
      ? dirname(process.env.MUX_HUB_STATE)
      : join(homedir(), ".mux")),
    "plugins",
  );
}

let current: { root: string; runtime: ReturnType<typeof createInstalledPluginRuntime> } | undefined;

export async function getPlugins(): Promise<readonly (InternalPlugin | InstalledPlugin)[]> {
  const root = pluginFolder();
  if (current?.root !== root) {
    current = { root, runtime: createInstalledPluginRuntime(root, [muxCorePlugin]) };
  }
  try {
    return await current.runtime.getAllPlugins();
  } catch {
    console.warn("Could not load installed plugins; using Core only.");
    return [muxCorePlugin];
  }
}

export async function installedPlugins(): Promise<readonly InstalledPlugin[]> {
  return (await getPlugins()).filter((plugin): plugin is InstalledPlugin => "specVersion" in plugin);
}
