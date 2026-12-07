export function createPluginRegistry<T extends { readonly id: string }>(
  entries: readonly T[],
) {
  const plugins = new Map<string, T>();
  for (const plugin of entries) {
    if (plugins.has(plugin.id)) throw new Error(`Duplicate plugin: ${plugin.id}`);
    plugins.set(plugin.id, plugin);
  }
  return {
    getAllPlugins: (): readonly T[] => [...plugins.values()],
    getPlugin: (id: string): T | undefined => plugins.get(id),
  };
}
