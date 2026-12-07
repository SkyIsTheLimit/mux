import { createTaskSchema } from '@mux/core/tasks/db'
import { workspaces } from './workspace.ts'

export const tasks = createTaskSchema(() => workspaces.id)
