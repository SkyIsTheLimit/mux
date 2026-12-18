import type { Ref } from 'react'
import type { Machine, ProjectLink } from '@mux/protocol'
import { NativeSelect, NativeSelectOption } from '@mux/ui/native-select'

import { Button } from '@mux/ui/button'
import { XIcon } from 'lucide-react'

function basename(localPath: string) {
  return localPath.split(/[\\/]/).filter(Boolean).at(-1) ?? localPath
}

export function LinkedProjectSelector({
  ref,
  onAdd,
  projects,
  selection,
  onSelect,
  onReset,
}: {
  ref: Ref<HTMLSelectElement>
  onAdd: () => void
  projects: NonNullable<Machine['projects']>
  selection: ProjectLink
  onSelect: (link: ProjectLink) => void
  onReset: () => void
}) {
  const project = projects.find((item) => item.id === selection.projectId)
  const worktrees = project?.worktrees ?? []

  return (
    <div
      aria-label="Linked project"
      role="group"
      className="pointer-events-auto grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 bg-card p-2 rounded-xl border"
    >
      <NativeSelect
        ref={ref}
        aria-label="Project"
        className="w-full"
        value={project?.id ?? ''}
        onChange={(event) => {
          const id = event.target.value
          if (id === 'add') return onAdd()
          const available = projects.find((item) => item.id === id)?.worktrees
          onSelect({
            projectId: id,
            worktreeId: available?.length === 1 ? available[0].id : '',
          })
        }}
      >
        <NativeSelectOption value="">
          {projects.length ? 'Select project' : 'No projects'}
        </NativeSelectOption>
        {projects.map(({ id, name }) => (
          <NativeSelectOption key={id} value={id}>
            {name}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="add">Add Project</NativeSelectOption>
      </NativeSelect>
      <NativeSelect
        aria-label="Worktree"
        className="w-full"
        value={
          worktrees.some(({ id }) => id === selection.worktreeId)
            ? selection.worktreeId
            : ''
        }
        disabled={!worktrees.length}
        onChange={(event) =>
          onSelect({
            projectId: selection.projectId,
            worktreeId: event.target.value,
          })
        }
      >
        <NativeSelectOption value="">Select worktree</NativeSelectOption>
        {worktrees.map(({ id, localPath, machine }) => (
          <NativeSelectOption key={id} value={id} title={localPath}>
            {machine &&
              worktrees.some(
                (other) =>
                  other.id !== id &&
                  basename(other.localPath) === basename(localPath),
              ) &&
              machine + ' · '}
            {basename(localPath)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="Unlink project"
        onClick={onReset}
      >
        <XIcon />
      </Button>
    </div>
  )
}
