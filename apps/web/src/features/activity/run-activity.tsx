import { useState } from 'react'
import { CircleAlertIcon } from 'lucide-react'
import { run as runSchema } from '@mux/protocol'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import type { Control } from '@mux/protocol'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CodingRunComposerControls } from './coding-run-composer-controls'
import type { CodingRunPromptAction } from './coding-run-composer-controls'
import { ActivityWindow } from './activity-window'
import { RunTranscript } from './run-transcript'
import { Spinner } from '@/components/ui/spinner'
import { PromptComposer, SendButton } from '@/features/prompt-composer'

export function RunActivity({
  id,
  busy,
  onControl,
}: {
  id: string
  busy: boolean
  onControl: (id: string, command: Control) => Promise<boolean>
}) {
  const [continuing, setContinuing] = useState(false)
  const [submittedFrom, setSubmittedFrom] = useState<string | null>()
  const [action, setAction] = useState<CodingRunPromptAction>('followUp')
  const [draft, setDraft] = useState('')
  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const { data: run, error } = useQuery({
    queryKey: ['run', id],
    queryFn: async ({ signal }) =>
      runSchema.parse(await request('runs/' + id, undefined, 'GET', signal)),
    refetchInterval: (q) => {
      const current = q.state.data
      return current &&
        (['running', 'queued'].includes(current.status) ||
          (current.status === 'completed' &&
            submittedFrom === (current.continuationId ?? null)))
        ? 1500
        : false
    },
  })
  if (!run)
    return (
      <ActivityWindow label="Coding run session">
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error.message}</AlertTitle>
          </Alert>
        ) : (
          <Spinner aria-label="Loading coding run" />
        )}
      </ActivityWindow>
    )
  const waitingForContinuation =
    run.status === 'completed' && submittedFrom === (run.continuationId ?? null)
  const queued = run.status === 'queued' || waitingForContinuation
  const composerMode = queued
    ? 'queued'
    : run.status === 'running'
      ? action
      : run.status === 'completed' && continuing
        ? 'continue'
        : undefined
  async function stop() {
    if (
      !(await onControl(id, {
        action: 'stop',
        continuationId: run?.continuationId ?? null,
      }))
    )
      return
    void client.invalidateQueries({ queryKey: ['run', id] })
    void client.invalidateQueries({ queryKey: ['activity'] })
  }
  const controls = composerMode ? (
    <PromptComposer
      className="mx-auto w-full md:max-w-[389px]"
      text={draft}
      onChange={setDraft}
      label={
        composerMode === 'continue'
          ? 'Continue this run'
          : 'Message the coding agent'
      }
      placeholder={
        composerMode === 'continue'
          ? 'Continue this run'
          : queued
            ? 'Waiting for the run to start…'
            : 'Message the coding agent'
      }
      sending={busy || waitingForContinuation}
      onSend={
        composerMode === 'queued'
          ? undefined
          : async (message, attachments) => {
              const ok = await onControl(run.id, {
                action: composerMode,
                continuationId: run.continuationId ?? null,
                message,
                ...(attachments.length && { attachments }),
              })
              if (ok) {
                if (composerMode === 'continue') {
                  setSubmittedFrom(run.continuationId ?? null)
                  setContinuing(false)
                }
                setDraft('')
                void client.invalidateQueries({ queryKey: ['run', id] })
                void client.invalidateQueries({
                  queryKey: ['run-transcript', id],
                })
                void client.invalidateQueries({ queryKey: ['activity'] })
              }
              return ok
            }
      }
    >
      <div className="absolute inset-x-2 bottom-2 flex justify-end">
        {composerMode === 'continue' ? (
          <SendButton />
        ) : (
          <CodingRunComposerControls
            action={composerMode}
            onActionChange={setAction}
            onStop={() => void stop()}
          />
        )}
      </div>
    </PromptComposer>
  ) : run.status === 'completed' ? (
    <Button
      variant="outline"
      disabled={busy}
      onClick={() => setContinuing(true)}
    >
      Continue
    </Button>
  ) : undefined

  return (
    <section
      aria-label="Run activity"
      className="flex flex-col gap-3 border-t pt-3"
    >
      {run.status === 'queued' && run.deliveryStatus === 'pending' && (
        <span className="sr-only">Waiting for Satellite</span>
      )}
      <ActivityWindow label="Coding run session" controls={controls}>
        <RunTranscript run={run} />
      </ActivityWindow>
    </section>
  )
}
