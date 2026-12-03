import type { NewTask, TaskEdit } from '@mux/protocol'

type TaskTransport = {
  request: (path: string, body?: object, method?: string) => Promise<unknown>
  refresh: () => Promise<unknown>
  submit: (path: string, body: object) => Promise<boolean>
}

export function createTaskActions({ request, refresh, submit }: TaskTransport) {
  return {
    createTask: async (input: NewTask) => {
      await request('tasks', input)
      await refresh()
    },
    edit: async (id: string, input: TaskEdit) => {
      await request(`tasks/${id}`, input, 'PATCH')
      await refresh()
    },
    remove: async (id: string) => {
      await request(`tasks/${id}`, undefined, 'DELETE')
      await refresh()
    },
    build: (id: string, targetId?: string) =>
      submit(`tasks/${id}/build`, { targetId }),
  }
}
