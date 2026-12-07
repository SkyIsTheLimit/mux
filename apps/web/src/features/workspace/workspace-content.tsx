import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AttachmentsButton,
  PromptComposer,
  SendButton,
} from '@/features/prompt-composer'
import {
  LinkProjectButton,
  ProjectSelector,
  useProjectLink,
} from '@/features/project-selector'
import { useEffect, useRef, useState } from 'react'

import { AskBotButton } from '@/features/bot-settings/ask-bot-button'
import { Button } from '@/components/ui/button'
import { CircleAlertIcon } from 'lucide-react'
import type { Machine } from '@mux/protocol'
import { WorkspaceMenu } from './workspace-menu'
import { MuxAvatar } from './mux-avatar'
import { ProjectSelector as ProjectBrowser } from './project-selector'
import { Spinner } from '@/components/ui/spinner'
import { WorkspacePanel } from './workspace-panel'
import { WorkspaceSelectorButton } from './workspace-selector-button'
import { WorkspaceSettingsMenu } from '@/features/user-preferences/workspace-settings-menu'
import { useChatDraft } from '@/features/chat'
import { ChatTitle } from '@/features/chat/chat-title'
import { BotTypingIndicator } from '@/features/chat/bot-typing-indicator'
import { useMachine } from './use-machine'
import { useMobile } from './use-mobile'
import { useVisualViewport } from './use-visual-viewport'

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
  const initialChatId = initialConnection?.chat?.id
  const draftKey =
    initialConnection?.workspaceChatId &&
    initialChatId &&
    initialChatId !== initialConnection.workspaceChatId
      ? `${workspaceKey}:${initialChatId}`
      : workspaceKey
  const { draft, draftMentions, setDraft, clearSentDraft } =
    useChatDraft(draftKey)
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
  const openChat = connection?.chats?.find(({ id }) => id === chat?.id)
  const chatBot = connection?.bots?.find(({ id }) => id === openChat?.botId)
  const showChatTitle = openChat && !chatBot
  const typingBots = responders?.bots.filter(({ id }) =>
    chat?.typingBotIds?.includes(id),
  )
  const askMessageId = chat?.needsResponderMessageId

  useEffect(() => {
    if (!projectBrowserTrigger.current) return
    if (projectsOpen) {
      projectBackButton.current?.focus()
    } else {
      projectBrowserTrigger.current.focus()
      projectBrowserTrigger.current = null
    }
  }, [projectsOpen])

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
          desktopSettings={
            <WorkspaceSettingsMenu
              mobile={false}
              satellites={connection?.machines}
            />
          }
          sending={sending}
          sentMessageId={sentMessageId}
          actions={{ build, createTask, edit, remove, control }}
          afterMessages={
            showChatTitle &&
            !!typingBots?.length && (
              <BotTypingIndicator names={typingBots.map(({ name }) => name)} />
            )
          }
          chatHeader={
            <header
              data-chat-edge="top"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-1 px-4 pt-[calc(max(1.25rem,env(safe-area-inset-top))+var(--mux-viewport-top,0px))] pb-4 md:py-6"
            >
              {showChatTitle ? (
                <ChatTitle title={openChat.title} />
              ) : (
                <MuxAvatar
                  pending={sendingChat || chat?.pending}
                  workspaceKey={workspaceKey}
                  mobile={mobile === true}
                  bot={chatBot}
                />
              )}
              <div className="pointer-events-auto absolute top-[max(1rem,env(safe-area-inset-top))] right-4 md:hidden">
                <WorkspaceSettingsMenu
                  mobile
                  satellites={connection?.machines}
                />
              </div>
              <div className="pointer-events-auto absolute top-[max(1rem,env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] flex items-center gap-2">
                <WorkspaceMenu
                  active={workspaceKey}
                  workspaces={workspaces}
                  bots={connection?.bots ?? []}
                  chats={connection?.chats ?? []}
                  activeChatId={chat?.id}
                  workspaceChatId={connection?.workspaceChatId}
                />
                {loading && <Spinner aria-label="Connecting to the machine" />}
              </div>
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
                  <ProjectSelector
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
                label={`Message ${chatBot?.name ?? (openChat ? 'chat' : 'Mux')}`}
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
                    <AttachmentsButton
                      aria-label="Projects"
                      onClick={(event) => {
                        projectBrowserTrigger.current = event.currentTarget
                        setProjectsOpen(true)
                      }}
                    />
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
