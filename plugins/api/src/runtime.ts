import type { InternalPlugin } from "./api.ts";
import { createPluginRegistry } from "./registry.ts";

export function createPluginRuntime(internalPlugins: readonly InternalPlugin[]) {
  return createPluginRegistry(internalPlugins);
}
