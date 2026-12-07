import { join } from "node:path";
import type { InternalPlugin } from "./api.ts";
import { loadPlugins, readPluginFile } from "./files.ts";
import type { InstalledPlugin } from "./files.ts";
import { createPluginRegistry } from "./registry.ts";

export function createPluginRuntime(internalPlugins: readonly InternalPlugin[]) {
  return createPluginRegistry(internalPlugins);
}

export function createInstalledPluginRuntime(root: string, internal: readonly InternalPlugin[]) {
  let registry = createPluginRegistry<InternalPlugin | InstalledPlugin>(internal);
  let revision: string | undefined;
  let refreshing: Promise<void> | undefined;
  async function refresh() {
    const marker = await readPluginFile(join(root, ".reload"), 64).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    if (marker !== revision) {
      refreshing ??= loadPlugins(root, (id, error) => {
        console.warn(`Plugin ${id} was not loaded:`, error instanceof Error ? error.message : "Invalid plugin.");
      }).then((external) => {
        registry = createPluginRegistry([...internal, ...external]);
        revision = marker;
      }).finally(() => { refreshing = undefined; });
      await refreshing;
    }
  }
  return {
    async getAllPlugins() {
      await refresh();
      return registry.getAllPlugins();
    },
    async getPlugin(id: string) {
      await refresh();
      return registry.getPlugin(id);
    },
  };
}
