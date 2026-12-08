import type {
  CoreWorkspaceTool,
  CoreWorkspaceToolInput,
} from '@mux/core/workspace-tools'
import type { hubClientForWorkspace } from './hub-client-for-workspace'

export function createPluginsClient(
  request: ReturnType<typeof hubClientForWorkspace>['request'],
) {
  return {
    get(pluginId: 'core') {
      return {
        getTool<TName extends CoreWorkspaceTool>(tool: TName) {
          return {
            execute: (input: CoreWorkspaceToolInput<TName>) =>
              request(`plugins/${pluginId}/tools/${tool}`, input),
          }
        },
      }
    },
  }
}
