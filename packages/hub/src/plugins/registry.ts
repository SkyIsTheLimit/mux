import { muxCorePlugin as core } from "@mux/core/internal-plugin";
import type { InternalPlugin } from "./contract.ts";

export const muxCorePlugin = core satisfies InternalPlugin;

export const internalPluginTools = {
  ...muxCorePlugin.read,
  ...muxCorePlugin.write,
} as const;
