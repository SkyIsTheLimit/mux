import type { Run } from '@mux/protocol'
import { centralDispatch } from './central-dispatch.server.ts'
import { assignedRun, syncRun } from './db/coding-runs.server.ts'
import { getHubDatabase } from './db/local.server.ts'
import type { Database } from './db/local.server.ts'

export async function reportRun(
  db: Database,
  machineId: string,
  run: Run,
  activate?: (workspaceId: string) => Promise<void>,
) {
  const assignment = await assignedRun(db, run.id, { machineId })
  if (!assignment || run.taskId !== assignment.entry.taskId) return false
  const changed = await syncRun(db, assignment.entry, run)
  if (changed) {
    await centralDispatch.emit('codingRuns.all.update', {
      runId: run.id,
      machineId,
    })
    if (run.status === 'completed') {
      const { workspaceId } = assignment
      try {
        await activate?.(workspaceId)
        await centralDispatch.emit('codingRuns.all.complete', {
          runId: run.id,
          machineId,
          workspaceId,
        })
      } catch (error) {
        // A notification failure must not turn a saved coding completion into a failed report.
        console.error('Could not route coding run completion:', error)
      }
    }
  }
  return true
}

export async function reportSatelliteRun(machineId: string, run: Run) {
  return reportRun(
    await getHubDatabase(),
    machineId,
    run,
    async (workspaceId) => {
      const { activateWorkspace } = await import('./machine.server.ts')
      await activateWorkspace(workspaceId)
    },
  )
}
