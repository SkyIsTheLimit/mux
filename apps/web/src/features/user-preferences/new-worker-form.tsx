import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { customWorkerEntry } from '@mux/protocol'
import type { CustomWorkerTarget, Machine } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { customWorkersKey } from './custom-workers'
import { Textarea } from '@/components/ui/textarea'

export function NewWorkerForm({
  satellites = [],
  onCreated,
}: {
  satellites?: Machine['machines']
  onCreated: () => void
}) {
  const id = useId()
  const name = useRef<HTMLInputElement>(null)

  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const [workerId] = useState(() => crypto.randomUUID())
  const [workerName, setWorkerName] = useState('')
  const [satelliteId, setSatelliteId] = useState('')
  const selected = satellites.find((satellite) => satellite.id === satelliteId)
  const create = useMutation({
    mutationFn: async (worker: CustomWorkerTarget) =>
      customWorkerEntry.parse(await request('workers/custom', worker)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: customWorkersKey })
      onCreated()
    },
  })
  const canCreate =
    workerName.trim().length > 0 && selected?.online && !create.isPending

  useEffect(() => {
    name.current?.focus()
  }, [])

  return (
    <form
      className="flex min-h-0 w-full flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canCreate) return
        const data = new FormData(event.currentTarget)
        create.mutate({
          id: workerId,
          name: workerName.trim(),
          description: String(data.get('description') ?? '').trim(),
          instructions: String(data.get('instructions') ?? ''),
          machineId: satelliteId,
        })
      }}
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        <div className="space-y-2">
          <Label
            className="text-sm font-normal text-muted-foreground/50"
            htmlFor={id + '-name'}
          >
            Name
          </Label>
          <Input
            id={id + '-name'}
            ref={name}
            value={workerName}
            maxLength={80}
            required
            disabled={create.isPending}
            onChange={(event) => setWorkerName(event.currentTarget.value)}
          />
        </div>
        <div className="space-y-2">
          <Label
            className="text-sm font-normal text-muted-foreground/50"
            htmlFor={id + '-description'}
          >
            Description
          </Label>
          <Textarea
            id={id + '-description'}
            name="description"
            rows={2}
            maxLength={240}
            readOnly={create.isPending}
          />
        </div>
        <div className="space-y-2">
          <Label
            className="text-sm font-normal text-muted-foreground/50"
            htmlFor={id + '-instructions'}
          >
            Instructions
          </Label>
          <Textarea
            id={id + '-instructions'}
            name="instructions"
            rows={4}
            maxLength={16000}
            readOnly={create.isPending}
          />
        </div>
        <div className="space-y-2">
          <Label
            className="text-sm font-normal text-muted-foreground/50"
            htmlFor={id + '-satellite'}
          >
            Satellite
          </Label>
          <NativeSelect
            className="w-full"
            id={id + '-satellite'}
            name="satellite"
            value={satelliteId}
            onChange={(event) => setSatelliteId(event.currentTarget.value)}
            disabled={satellites.length === 0 || create.isPending}
            required
          >
            <NativeSelectOption value="" disabled>
              {satellites.length
                ? 'Select a Satellite'
                : 'No Satellites paired'}
            </NativeSelectOption>
            {satellites.map((satellite) => (
              <NativeSelectOption key={satellite.id} value={satellite.id}>
                {satellite.name}
                {satellite.online ? '' : ' (offline)'}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>
      {create.isError && (
        <p role="alert" className="text-destructive">
          {create.error.message}
        </p>
      )}
      {selected && !selected.online && (
        <p className="text-muted-foreground">
          Reconnect the selected Satellite to create this worker.
        </p>
      )}
      <div className="flex shrink-0 justify-end">
        <Button type="submit" disabled={!canCreate}>
          {create.isPending ? 'Creating…' : 'Create Worker'}
        </Button>
      </div>
    </form>
  )
}
