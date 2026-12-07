import { createCodingRunArtifactSchema } from '@mux/core/artifacts/db'
import { defineCodingRunTables } from '@mux/core/coding-agents/db'
import { artifacts, localFolders } from './workspace.ts'
import { machines } from './hub.ts'
import { projectTasks } from './project-tasks.ts'
import { gitWorktrees } from './git.ts'

export const { codingRuns, codingRunEvents } = defineCodingRunTables({
  worktreeId: () => gitWorktrees.id,
  machineId: () => machines.id,
  projectTask: () => [projectTasks.projectId, projectTasks.taskId],
  localFolder: () => [
    localFolders.id,
    localFolders.projectId,
    localFolders.machineId,
  ],
})

export const codingRunArtifacts = createCodingRunArtifactSchema(
  () => codingRuns.id,
  () => artifacts.id,
)
