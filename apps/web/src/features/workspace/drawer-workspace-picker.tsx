import { useId, useState } from 'react'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { selectWorkspace } from './workspace-actions'

export type WorkspaceOption = { id: string; name: string }

export function DrawerWorkspacePicker({
  active,
  workspaces,
}: {
  active: string
  workspaces: WorkspaceOption[]
}) {
  const inputId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const current = workspaces.find(({ id }) => id === active) ?? null

  async function switchWorkspace(workspace: WorkspaceOption | null) {
    if (!workspace || workspace.id === active || pending) return

    setError(false)
    setPending(true)
    try {
      await selectWorkspace({ data: { action: 'switch', id: workspace.id } })
      window.location.reload()
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm text-label font-label">
        Workspace
      </label>
      <Combobox
        items={workspaces}
        value={current}
        itemToStringLabel={(workspace) => workspace.name}
        itemToStringValue={(workspace) => workspace.id}
        disabled={pending}
        onValueChange={(workspace) => void switchWorkspace(workspace)}
      >
        <ComboboxInput
          id={inputId}
          disabled={pending}
          placeholder="Find a workspace"
        />
        <ComboboxContent>
          <ComboboxEmpty>No matching workspaces</ComboboxEmpty>
          <ComboboxList>
            {(workspace: WorkspaceOption) => (
              <ComboboxItem key={workspace.id} value={workspace}>
                {workspace.name}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          Could not open that workspace.
        </p>
      )}
    </div>
  )
}
