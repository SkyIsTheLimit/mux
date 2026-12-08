import { Alert, AlertTitle } from '@mux/ui/alert'
import {
  PromptComposer,
  SendButton,
} from '@/features/workspace/components/prompt-composer'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { ActivityWindow } from '../activity-window'
import { Button } from '@mux/ui/button'
import { CircleAlertIcon } from 'lucide-react'
import { CodingRunComposerControls } from './run-composer-controls'
import { CodingRunModelSelector } from './run-model-selector'
import type { CodingRunPromptAction } from './run-composer-controls'
import type { Control } from '@mux/protocol'
import { CodingAgentRunActivity } from './agent-run-activity'
import { Spinner } from '@mux/ui/spinner'
import { run as runSchema } from '@mux/protocol'
import { useRef, useState } from 'react'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'

export function RunActivity({
  id,
  busy,
  onControl,
}: {
  id: string
  busy: boolean
  onControl: (id: string, command: Control) => Promise<boolean>
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [continuing, setContinuing] = useState(false)
  const [submittedFrom, setSubmittedFrom] = useState<string | null>()
  const [action, setAction] = useState<CodingRunPromptAction>('followUp')
  const [draft, setDraft] = useState('')
  const [model, setModel] = useState<string>()
  const { request, workspaceKey } = useWorkspaceClient()
  const client = useQueryClient()
  const { data: run, error } = useQuery({
    queryKey: ['run', id, workspaceKey],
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
      <section
        aria-label="Run activity"
        className="flex flex-col gap-3 border-t pt-1"
      >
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
      </section>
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
    void client.invalidateQueries({ queryKey: ['run', id, workspaceKey] })
    void client.invalidateQueries({ queryKey: ['activity', workspaceKey] })
  }
  const controls = composerMode ? (
    <PromptComposer
      className="mx-auto w-full md:max-w-97.25"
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
                ...(composerMode === 'continue' && model && { model }),
                ...(attachments.length && { attachments }),
              })
              if (ok) {
                if (composerMode === 'continue') {
                  setSubmittedFrom(run.continuationId ?? null)
                  setContinuing(false)
                }
                setDraft('')
                void client.invalidateQueries({
                  queryKey: ['run', id, workspaceKey],
                })
                void client.invalidateQueries({
                  queryKey: ['run-transcript', id, workspaceKey],
                })
                void client.invalidateQueries({
                  queryKey: ['activity', workspaceKey],
                })
              }
              return ok
            }
      }
    >
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <CodingRunModelSelector
          runId={run.id}
          value={
            composerMode === 'continue' || waitingForContinuation
              ? model
              : run.model
          }
          onChange={composerMode === 'continue' && !busy ? setModel : undefined}
        />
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
      onClick={() => {
        setModel(run.model)
        setContinuing(true)
      }}
    >
      Continue
    </Button>
  ) : undefined

  return (
    <section
      aria-label="Run activity"
      className="flex flex-col gap-3 border-t pt-1"
    >
      <ActivityWindow
        label="Coding run session"
        controls={controls}
        scrollRef={scrollRef}
      >
        {run.status === 'queued' && run.deliveryStatus === 'pending' && (
          <span className="sr-only">Waiting for Satellite</span>
        )}
        <CodingAgentRunActivity run={run} scrollRef={scrollRef} />
      </ActivityWindow>
    </section>
  )
}
