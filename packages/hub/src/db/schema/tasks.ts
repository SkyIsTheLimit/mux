import { createTaskSchema } from '@mux/tasks/schema'
import { workspaces } from './workspace.ts'

export const tasks = createTaskSchema(() => workspaces.id)
