import { coreWorkspaceTools } from '@mux/core/workspace-tools'
import type { InternalPlugin } from '@mux/plugins/api'
import { newTask, projectId, taskEdit } from '@mux/protocol'
import { z } from 'zod'
import type { ZodType } from 'zod'
import { GatewayRejected } from '../gateway.server.ts'
import type { WorkspaceApi } from './context.ts'

type Service = WorkspaceApi['Bindings']['service']
type Tool = keyof typeof coreWorkspaceTools

const taskIdentity = z.object({ taskId: projectId })
const taskUpdate = taskIdentity.extend({ changes: taskEdit })
const taskStart = taskIdentity.extend({ targetId: projectId.optional() })

function input<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new GatewayRejected('Invalid tool arguments.', 400)
  return result.data
}

function hasWebBinding(tool: string): tool is Tool {
  return Object.hasOwn(coreWorkspaceTools, tool)
}

export async function executeCoreTool(
  plugin: InternalPlugin,
  tool: string,
  value: unknown,
  service: Service,
): Promise<Response | undefined> {
  if (
    !hasWebBinding(tool) ||
    !Object.hasOwn(plugin.write, coreWorkspaceTools[tool])
  )
    return

  switch (tool) {
    case 'task_create':
      return Response.json(
        { id: await service.createTask(input(newTask, value)) },
        { status: 201 },
      )
    case 'task_update': {
      const { taskId, changes } = input(taskUpdate, value)
      if (await service.edit(taskId, changes))
        return new Response(null, { status: 204 })
      if (await service.taskStatus(taskId))
        throw new GatewayRejected(
          'This task cannot be edited in its current status.',
          409,
        )
      throw new GatewayRejected('This task no longer exists.', 404)
    }
    case 'task_delete': {
      const { taskId } = input(taskIdentity, value)
      const result = await service.remove(taskId)
      if (result === 'deleted') return new Response(null, { status: 204 })
      if (result === 'running')
        throw new GatewayRejected(
          'Stop the active run before deleting this task.',
          409,
        )
      throw new GatewayRejected('This task no longer exists.', 404)
    }
    case 'task_start': {
      const { taskId, targetId } = input(taskStart, value)
      const run = await service.build(taskId, targetId)
      if (!run)
        throw new GatewayRejected('This task cannot start right now.', 409)
      return Response.json(run, { status: 201 })
    }
  }
}
