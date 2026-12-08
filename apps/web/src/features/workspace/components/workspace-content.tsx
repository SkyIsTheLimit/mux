import { Alert, AlertDescription, AlertTitle } from '@mux/ui/alert'
import {
  AttachmentsButton,
  PromptComposer,
  SendButton,
} from '@/features/workspace/components/prompt-composer'
import { LinkProjectButton, LinkedProjectSelector } from '@/features/projects/components'
import { useProjectLink } from '@/features/projects/hooks/use-project-link'
import { useEffect, useRef, useState } from 'react'

import { AskBotButton } from '@/features/workspace/components/chat/ask-bot-button'
import { Button } from '@mux/ui/button'
import { CircleAlertIcon } from 'lucide-react'
import type { Machine } from '@mux/protocol'
import { MuxAvatar } from './mux-avatar'
import { ProjectBrowser } from '../../projects/components/project-browser'
import { Spinner } from '@mux/ui/spinner'
import { WorkspacePanel } from './workspace-panel'
import { WorkspaceSelectorButton } from './workspace-selector-button'
import { WorkspaceSettingsMenu } from '@/features/settings/components/workspace-settings-menu'
import { useChatDraft } from '@/features/workspace/hooks/use-chat-draft'
import { useMachine } from '../hooks/use-machine'
import { useMobile } from '../hooks/use-mobile'
import { useVisualViewport } from '../hooks/use-visual-viewport'

export type WorkspaceProps = {
  workspaceKey: string
  initialConnection?: Machine
  workspaces?: { id: string; name: string }[]
}

export function WorkspaceContent({
  workspaceKey,
  initialConnection,
  workspaces,
}: WorkspaceProps) {
  const mobile = useMobile()
  const [projectsOpen, setProjectsOpen] = useState(false)
  const projectBrowserTrigger = useRef<HTMLButtonElement>(null)
  const projectBackButton = useRef<HTMLButtonElement>(null)
  const { draft, draftMentions, setDraft, clearSentDraft } =
    useChatDraft(workspaceKey)
  useVisualViewport()
  const machine = useMachine(initialConnection)
  const {
    build,
    clearChat,
    connection,
    control,
    createTask,
    dismissError,
    edit,
    error,
    loading,
    remove,
    send,
    sending,
    sendingChat,
    sentMessageId,
  } = machine
  const link = useProjectLink(workspaceKey)
  const projects = connection?.projects ?? []
  const target =
    link.open &&
    projects
      .find(({ id }) => id === link.projectId)
      ?.worktrees?.some(({ id }) => id === link.worktreeId)
      ? { projectId: link.projectId, worktreeId: link.worktreeId }
      : undefined
  const chat = connection?.chat
  const alert = error || chat?.error
  const responders = chat?.responders
  const askMessageId = chat?.needsResponderMessageId

  function openProjectBrowser(returnFocus: HTMLButtonElement | null) {
    projectBrowserTrigger.current = returnFocus
    setProjectsOpen(true)
  }

  useEffect(() => {
    if (!projectBrowserTrigger.current) return
    if (projectsOpen) {
      projectBackButton.current?.focus()
    } else {
      projectBrowserTrigger.current.focus()
      projectBrowserTrigger.current = null
    }
  }, [projectsOpen])

  function settingsMenu(presentation: 'drawer' | 'dialog') {
    return (
      <WorkspaceSettingsMenu
        presentation={presentation}
        loadingProjects={loading}
        projects={connection && projects}
        satellites={connection?.machines}
        onAddProject={openProjectBrowser}
      />
    )
  }

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:h-[var(--mux-viewport-bottom,100dvh)]">
      {projectsOpen && (
        <ProjectBrowser
          connection={connection}
          backButtonRef={projectBackButton}
          onClose={() => setProjectsOpen(false)}
          onListFolders={machine.listFolders}
          onAdd={machine.addProject}
          onSelect={machine.selectProject}
        />
      )}
      <div
        hidden={projectsOpen}
        className="relative flex min-h-0 flex-1 flex-col"
      >
        {alert && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>
              <div className="flex flex-wrap items-center gap-3">
                <span>{alert}</span>
                {error && (
                  <Button variant="outline" size="sm" onClick={dismissError}>
                    Dismiss
                  </Button>
                )}
              </div>
            </AlertDescription>
          </Alert>
        )}
        <WorkspacePanel
          connection={connection}
          desktopSettings={settingsMenu('dialog')}
          sending={sending}
          sentMessageId={sentMessageId}
          actions={{ build, createTask, edit, remove, control }}
          chatHeader={
            <header
              data-chat-edge="top"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-1 px-4 pt-[calc(max(1.25rem,env(safe-area-inset-top))+var(--mux-viewport-top,0px))] pb-4 md:py-6"
            >
              <MuxAvatar
                pending={sendingChat || chat?.pending}
                workspaceKey={workspaceKey}
                mobile={mobile === true}
              />
              {mobile !== false && (
                <div className="pointer-events-auto absolute top-[max(1rem,env(safe-area-inset-top))] right-4 md:hidden">
                  {settingsMenu('drawer')}
                </div>
              )}
              {loading && (
                <Spinner
                  className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+var(--mux-viewport-top,0px))] left-[max(0.75rem,env(safe-area-inset-left))] z-10"
                  aria-label="Connecting to the machine"
                />
              )}
            </header>
          }
          composer={
            <div className="flex flex-col gap-1">
              {connection?.online === false && (
                <div className="pointer-events-auto mx-auto w-full md:max-w-[389px]">
                  <Alert>
                    <CircleAlertIcon />
                    <AlertTitle>
                      No Satellite connected for this project
                    </AlertTitle>
                    <AlertDescription>
                      Mux chat is available. Builds wait for their assigned
                      Satellite.
                    </AlertDescription>
                  </Alert>
                </div>
              )}
              {askMessageId && responders && responders.bots.length > 0 && (
                <div className="pointer-events-auto mx-auto flex w-full justify-end md:max-w-[389px]">
                  <AskBotButton
                    bots={responders.bots}
                    onAsk={(id) => void machine.askBot(askMessageId, id)}
                  />
                </div>
              )}
              {link.open && (
                <div className="mx-auto w-full md:max-w-[389px]">
                  <LinkedProjectSelector
                    projects={projects}
                    selection={link}
                    onSelect={link.select}
                    onReset={link.reset}
                  />
                </div>
              )}
              <PromptComposer
                key={workspaceKey}
                className="mx-auto w-full md:max-w-[500px]"
                placeholder="Hi, what are we working on today?"
                label="Message Mux"
                text={draft}
                draftMentions={draftMentions}
                mentionOptions={responders?.bots}
                onChange={setDraft}
                disabled={!chat}
                sending={sending}
                onSend={
                  link.open && !target
                    ? undefined
                    : async (message, attachments, mentions) => {
                        if (
                          !(await send(message, target, attachments, mentions))
                        )
                          return false
                        clearSentDraft()
                      }
                }
              >
                <div className="absolute inset-x-2 bottom-2 flex justify-between">
                  <div className="flex min-w-0 items-center gap-1">
                    <AttachmentsButton disabled />
                    {workspaces && (
                      <WorkspaceSelectorButton
                        active={workspaceKey}
                        workspaces={workspaces}
                        onClear={chat?.messages.length ? clearChat : undefined}
                      />
                    )}
                  </div>
                  <div className="flex gap-1">
                    <LinkProjectButton
                      pressed={link.open}
                      onClick={link.toggle}
                    />
                    <SendButton />
                  </div>
                </div>
              </PromptComposer>
            </div>
          }
        />
      </div>
    </main>
  )
}
