import type { GatewaySnapshot, PromptImage } from '@mux/protocol'
import type { GatewayClient } from '../gateway.server.ts'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { artifactFilename, isNativeRunData, promptImageMimeType } from '@mux/protocol'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Database } from './local.server.ts'
import {
  artifacts,
  botRunArtifacts,
  codingRunArtifacts,
  codingRuns,
  projectTaskArtifacts,
  projectTasks,
  projects,
} from './schema/schema.ts'

const imageTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
}

export const artifactMetadata = {
  id: artifacts.id,
  filename: artifacts.filename,
  category: artifacts.category,
  preview: artifacts.preview,
  botRunId: botRunArtifacts.botRunId,
  codingRunId: codingRunArtifacts.codingRunId,
  projectTaskId: projectTaskArtifacts.projectTaskId,
}

export function listArtifacts(db: Database, workspaceId: string) {
  return db
    .select(artifactMetadata)
    .from(artifacts)
    .leftJoin(botRunArtifacts, eq(botRunArtifacts.artifactId, artifacts.id))
    .leftJoin(
      codingRunArtifacts,
      eq(codingRunArtifacts.artifactId, artifacts.id),
    )
    .leftJoin(
      projectTaskArtifacts,
      eq(projectTaskArtifacts.artifactId, artifacts.id),
    )
    .where(eq(artifacts.workspaceId, workspaceId))
    .orderBy(desc(artifacts.createdAt), desc(artifacts.id))
}

export function artifactDirectory() {
  return join(process.env.MUX_HUB_STATE ?? '', 'artifacts')
}

export function createArtifactStore(
  db: Database,
  workspaceId: string,
  directory: string,
) {
  const owned = (id: string) =>
    and(eq(artifacts.id, id), eq(artifacts.workspaceId, workspaceId))
  return {
    async save(
      source:
        | { botRunId: string }
        | { codingRunId: string; projectTaskId: string }
        | Record<string, never>,
      id: string,
      name: string,
      body: Uint8Array<ArrayBuffer>,
      replace = false,
    ) {
      if (isNativeRunData(body))
        throw new Error('Native session logs stay on the machine.')
      const current = replace
        ? await db
            .select({ objectKey: artifacts.objectKey })
            .from(artifacts)
            .where(owned(id))
            .get()
        : undefined
      if (replace && !current) return false
      const filename = artifactFilename.parse(name)
      const extension = filename.split('.').at(-1)?.toLowerCase() ?? ''
      const mediaType = Object.hasOwn(imageTypes, extension)
        ? imageTypes[extension]
        : /^(md|markdown)$/.test(extension)
          ? 'text/markdown'
          : 'application/octet-stream'
      const category = mediaType.startsWith('image/')
        ? 'Images'
        : mediaType === 'text/markdown'
          ? 'Markdown'
          : 'Others'
      const preview =
        category === 'Markdown'
          ? new TextDecoder()
              .decode(body.subarray(0, 1024))
              .trim()
              .slice(0, 240)
          : ''
      const objectKey = `${workspaceId}/${id}/${crypto.randomUUID()}`
      const path = join(directory, objectKey)
      await mkdir(dirname(path), { recursive: true, mode: 0o700 })
      await writeFile(path, body, { mode: 0o600, flag: 'wx' })
      try {
        if (current) {
          const changed = await db
            .update(artifacts)
            .set({ filename, mediaType, category, preview, objectKey })
            .where(and(owned(id), eq(artifacts.objectKey, current.objectKey)))
            .returning({ id: artifacts.id })
          if (!changed.length) {
            await rm(path, { force: true })
            return false
          }
        } else {
          await db.batch([
            db.insert(artifacts).values({
              id,
              workspaceId,
              objectKey,
              filename,
              mediaType,
              category,
              preview,
              createdAt: Date.now(),
            }),
            ...('botRunId' in source && source.botRunId
              ? [
                  db
                    .insert(botRunArtifacts)
                    .values({ artifactId: id, botRunId: source.botRunId }),
                ]
              : []),
            ...('codingRunId' in source && source.codingRunId
              ? [
                  db.insert(codingRunArtifacts).values({
                    artifactId: id,
                    codingRunId: source.codingRunId,
                  }),
                ]
              : []),
            ...('projectTaskId' in source && source.projectTaskId
              ? [
                  db.insert(projectTaskArtifacts).values({
                    artifactId: id,
                    projectTaskId: source.projectTaskId,
                  }),
                ]
              : []),
          ])
        }
      } catch (error) {
        await rm(path, { force: true })
        throw error
      }
      if (current) await rm(join(directory, current.objectKey), { force: true })
      return true
    },
    publish(
      source:
        | { botRunId: string }
        | { codingRunId: string; projectTaskId: string }
        | Record<string, never>,
      id: string,
      name: string,
      body: Uint8Array<ArrayBuffer>,
    ) {
      return this.save(source, id, name, body)
    },
    async get(id: string) {
      const record = await db
        .select({
          ...artifactMetadata,
          objectKey: artifacts.objectKey,
          mediaType: artifacts.mediaType,
        })
        .from(artifacts)
        .leftJoin(botRunArtifacts, eq(botRunArtifacts.artifactId, artifacts.id))
        .leftJoin(
          codingRunArtifacts,
          eq(codingRunArtifacts.artifactId, artifacts.id),
        )
        .leftJoin(
          projectTaskArtifacts,
          eq(projectTaskArtifacts.artifactId, artifacts.id),
        )
        .where(owned(id))
        .get()
      if (!record) return
      const { objectKey, mediaType, ...metadata } = record
      const text = mediaType.startsWith('image/')
        ? undefined
        : (await readFile(join(directory, objectKey), 'utf8')).slice(0, 32000)
      return { ...metadata, text }
    },
    async readPromptImage(id: string): Promise<PromptImage | undefined> {
      const record = await db
        .select({ objectKey: artifacts.objectKey, mediaType: artifacts.mediaType })
        .from(artifacts)
        .where(owned(id))
        .get()
      const mimeType = promptImageMimeType.safeParse(record?.mediaType)
      if (!record || !mimeType.success) return
      const base64 = await readFile(join(directory, record.objectKey), 'base64')
      return { mimeType: mimeType.data, base64 }
    },
    async remove(id: string) {
      const removed = await db
        .delete(artifacts)
        .where(owned(id))
        .returning({ objectKey: artifacts.objectKey })
      if (!removed.length) return false
      await rm(join(directory, removed[0].objectKey), { force: true })
      return true
    },
    async download(id: string, thumbnail: boolean) {
      const row = (await db.select().from(artifacts).where(owned(id))).at(0)
      if (!row || (thumbnail && row.category !== 'Images'))
        return new Response(null, { status: 404 })
      const body = await readFile(join(directory, row.objectKey)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error
        },
      )
      if (!body) return new Response(null, { status: 404 })
      const disposition =
        thumbnail && row.mediaType !== 'image/svg+xml' ? 'inline' : 'attachment'
      return new Response(new Uint8Array(body), {
        headers: {
          'Content-Type': row.mediaType,
          'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(row.filename).replace(/'/g, '%27')}`,
          'Content-Length': String(body.length),
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        },
      })
    },
  }
}
export type ArtifactStore = ReturnType<typeof createArtifactStore>

export async function importCodingArtifacts(
  db: Database,
  workspaceId: string,
  store: ArtifactStore,
  machineId: string,
  snapshot: GatewaySnapshot,
  load: NonNullable<GatewayClient['artifact']>,
) {
  const offers = snapshot.runs.filter((run) => run.artifactIds?.length)
  if (!offers.length) return
  const [assigned, stored] = await db.batch([
    db
      .select({
        id: codingRuns.id,
        projectTaskId: sql<string>`${projectTasks.id}`.as('project_task_id'),
      })
      .from(codingRuns)
      .innerJoin(projects, eq(projects.id, codingRuns.projectId))
      .innerJoin(
        projectTasks,
        and(
          eq(codingRuns.taskId, projectTasks.taskId),
          eq(codingRuns.projectId, projectTasks.projectId),
        ),
      )
      .where(
        and(
          eq(projects.workspaceId, workspaceId),

          eq(codingRuns.targetMachineId, machineId),
          inArray(
            codingRuns.id,
            offers.map((run) => run.id),
          ),
        ),
      ),
    db
      .select({ id: artifacts.id })
      .from(artifacts)
      .innerJoin(
        codingRunArtifacts,
        eq(codingRunArtifacts.artifactId, artifacts.id),
      )
      .where(
        and(
          eq(artifacts.workspaceId, workspaceId),
          inArray(
            codingRunArtifacts.codingRunId,
            offers.map((run) => run.id),
          ),
        ),
      ),
  ])
  const assignments = new Map(
    assigned.map((row) => [row.id, row.projectTaskId]),
  )
  const known = new Set(stored.map((row) => row.id))
  for (const run of offers) {
    const projectTaskId = assignments.get(run.id)
    if (!projectTaskId) continue
    for (const id of run.artifactIds ?? []) {
      if (known.has(id)) continue
      const file = await load(run.id, id)
      await store.publish(
        { codingRunId: run.id, projectTaskId },
        id,
        file.filename,
        Uint8Array.from(atob(file.base64), (ch) => ch.charCodeAt(0)),
      )
      known.add(id)
    }
  }
}
