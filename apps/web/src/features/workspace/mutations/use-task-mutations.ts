import { useMutation } from '@tanstack/react-query'
import type { TaskEdit } from '@mux/protocol'
import { createPluginsClient } from '@/lib/plugins-client'

export function useTaskMutations(
  request: Parameters<typeof createPluginsClient>[0],
  refresh: () => Promise<void>,
) {
  const core = createPluginsClient(request).get('core')
  const create = useMutation({
    mutationFn: core.getTool('task_create').execute,
    onSuccess: refresh,
  })
  const edit = useMutation({
    mutationFn: core.getTool('task_update').execute,
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: core.getTool('task_delete').execute,
    onSuccess: refresh,
  })
  return {
    create: async (data: Parameters<typeof create.mutateAsync>[0]) => {
      await create.mutateAsync(data)
    },
    edit: async (taskId: string, changes: TaskEdit) => {
      await edit.mutateAsync({ taskId, changes })
    },
    remove: async (taskId: string) => {
      await remove.mutateAsync({ taskId })
    },
    start: core.getTool('task_start').execute,
  }
}
