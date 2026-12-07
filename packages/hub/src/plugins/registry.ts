import { muxCorePlugin as core } from "@mux/core/internal-plugin";
import type { InternalPlugin } from "@mux/plugins/api";
import { createPluginRuntime } from "@mux/plugins/runtime";

export const muxCorePlugin = core satisfies InternalPlugin;

export const plugins = createPluginRuntime([muxCorePlugin]);

export const internalPluginTools = {
  ...muxCorePlugin.read,
  ...muxCorePlugin.write,
} as const;
