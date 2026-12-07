import {
  createArtifactMetadata,
  createArtifactStore as createStore,
  listArtifacts as list,
} from '@mux/core/artifacts/server'
import type { ArtifactStore } from '@mux/core/artifacts/server'
import type { GatewaySnapshot } from '@mux/protocol'
import {
  artifactFilename,
  isNativeRunData,
  promptImageMimeType,
} from '@mux/protocol'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { join } from 'node:path'
import type { GatewayClient } from '../gateway.server.ts'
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

const artifactTables = { artifacts, botRunArtifacts, codingRunArtifacts, projectTaskArtifacts }

export type { ArtifactStore } from '@mux/core/artifacts/server'

export const artifactMetadata = createArtifactMetadata(artifactTables)

export function listArtifacts(db: Database, workspaceId: string) {
  return list(db, artifactTables, workspaceId)
}

export function artifactDirectory() {
  return join(process.env.MUX_HUB_STATE ?? '', 'artifacts')
}

export function createArtifactStore(
  db: Database,
  workspaceId: string,
  directory: string,
) {
  return createStore(db, artifactTables, workspaceId, directory, {
    isNativeRunData,
    parseFilename: (name) => artifactFilename.parse(name),
    promptImageType: (type) => promptImageMimeType.safeParse(type).data,
  })
}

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
