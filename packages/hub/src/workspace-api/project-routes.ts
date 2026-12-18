import { Hono } from 'hono'
import {
  gitCommand,
  localFolderPath,
  newFolder,
  projectId,
} from '@mux/protocol'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const projectRoutes = new Hono<WorkspaceApi>()
  .get('/folders', async (c) => {
    const path = localFolderPath.optional().safeParse(c.req.query('path'))
    const machine = projectId.safeParse(c.req.query('machineId'))
    if (!path.success || !machine.success)
      return c.json({ error: 'Choose a folder and Satellite.' }, 400)
    return c.json(
      await c.env.service.folders(path.data, machine.data),
      200,
      noCache,
    )
  })
  .post('/folders', async (c) => {
    const input = newFolder
      .extend({ machineId: projectId })
      .safeParse(await c.req.json().catch(() => null))
    if (!input.success)
      return c.json(
        { error: 'Choose a Satellite, parent and valid folder name.' },
        400,
      )
    const { path, name, machineId } = input.data
    return c.json(await c.env.service.createFolder(path, name, machineId), 201)
  })
  .post('/projects', async (c) => {
    const body = await c.req.json().catch(() => null)
    const path = localFolderPath.safeParse(body?.path)
    const machine = projectId.safeParse(body?.machineId)
    const project = projectId.optional().safeParse(body?.projectId)
    if (!path.success || !machine.success || !project.success)
      return c.json({ error: 'Choose a Satellite and folder.' }, 400)
    await c.env.service.addProject(path.data, machine.data, project.data)
    return c.body(null, 204)
  })
  .post('/projects/select', async (c) => {
    const id = projectId.safeParse((await c.req.json().catch(() => null))?.id)
    if (!id.success) return c.json({ error: 'Choose a project.' }, 400)
    await c.env.service.chooseProject(id.data)
    return c.body(null, 204)
  })
  .post('/worktrees/:id/git', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const command = gitCommand.safeParse(await c.req.json().catch(() => null))
    if (!command.success)
      return c.json({ error: 'Choose a Git operation.' }, 400)
    const output = await c.env.service.git(id.data, command.data)
    return Response.json(output)
  })
