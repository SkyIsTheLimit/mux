import { Hono } from 'hono'
import { newTask, projectId, taskEdit } from '@mux/protocol'
import type { WorkspaceApi } from './context.ts'

export const taskRoutes = new Hono<WorkspaceApi>()
  .post('/tasks', async (c) => {
    const input = newTask.safeParse(await c.req.json().catch(() => null))
    if (!input.success)
      return c.json(
        {
          error:
            'Enter a title and description and check the project selection.',
        },
        400,
      )
    return c.json({ id: await c.env.service.createTask(input.data) }, 201)
  })
  .patch('/tasks/:id', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const input = taskEdit.safeParse(await c.req.json().catch(() => null))
    if (!input.success)
      return c.json({ error: 'Enter a title and a description.' }, 400)
    const { service } = c.env
    if (await service.edit(id.data, input.data)) return c.body(null, 204)
    return (await service.taskStatus(id.data))
      ? c.json(
          { error: 'This task cannot be edited in its current status.' },
          409,
        )
      : c.json({ error: 'This task no longer exists.' }, 404)
  })
  .delete('/tasks/:id', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const result = await c.env.service.remove(id.data)
    if (result === 'deleted') return c.body(null, 204)
    return result === 'running'
      ? c.json({ error: 'Stop the active run before deleting this task.' }, 409)
      : c.json({ error: 'This task no longer exists.' }, 404)
  })
  .post('/tasks/:id/build', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const body = await c.req.json().catch(() => null)
    const target = projectId.optional().safeParse(body?.targetId)
    if (!target.success)
      return c.json({ error: 'Choose a valid run target.' }, 400)
    const run = await c.env.service.build(id.data, target.data)
    return run
      ? c.json(run, 201)
      : c.json({ error: 'This task cannot start right now.' }, 409)
  })
