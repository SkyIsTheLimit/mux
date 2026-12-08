import { machineQuery, machineKey } from '../queries/workspace-queries'
import { useState } from 'react'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { folderListing } from '@mux/protocol'
import { useTaskMutations } from '../mutations/use-task-mutations'
import type { Control, ProjectLink, PromptImage } from '@mux/protocol'

import type { PromptMention } from '@/features/workspace/components/prompt-composer/mentions'

export function useMachine() {
  const workspace = useWorkspaceClient()
  const { request, workspaceKey } = workspace
  const queryClient = useQueryClient()
  const {
    data: connection,
    error,
    isPending: loading,
  } = useQuery({ ...machineQuery(workspace), refetchInterval: 1500 })
  const online = !error && (connection?.online ?? Boolean(connection))
  const [actionError, setActionError] = useState('')
  const [sending, setSending] = useState(false)
  const [sendingChat, setSendingChat] = useState(false)
  const [sentMessageId, setSentMessageId] = useState<string>()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: machineKey(workspaceKey) })
  const taskMutations = useTaskMutations(request, refresh)
  async function runAction(operation: () => Promise<unknown>, isChat = false) {
    setSending(true)
    if (isChat) setSendingChat(true)
    setActionError('')
    try {
      const result = await operation()
      if (
        isChat &&
        result &&
        typeof result === 'object' &&
        'messageId' in result &&
        typeof result.messageId === 'string'
      ) {
        setSentMessageId(result.messageId)
      }
      await refresh()
      return true
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'The action did not complete.',
      )
      return false
    } finally {
      setSending(false)
      if (isChat) setSendingChat(false)
    }
  }
  const submit = (path: string, body: object) =>
    runAction(() => request(path, body), path === 'chat')
  return {
    connection,
    error: error?.message || actionError,
    online,
    loading,
    sending,
    sendingChat,
    sentMessageId,
    refresh,
    dismissError: () => setActionError(''),
    listFolders: (path?: string, machineId?: string) =>
      queryClient.query({
        queryKey: ['machine-folders', workspaceKey, machineId, path],
        queryFn: async ({ signal }) => {
          const query = new URLSearchParams()
          if (path) query.set('path', path)
          if (machineId) query.set('machineId', machineId)
          return folderListing.parse(
            await request('folders?' + query, undefined, 'GET', signal),
          )
        },
      }),
    addProject: async (
      path: string,
      machineId?: string,
      projectId?: string,
    ) => {
      await request('projects', { path, machineId, projectId })
      await refresh()
    },
    selectProject: async (id: string) => {
      await request('projects/select', { id })
      await refresh()
    },
    send: (
      message: string,
      project?: ProjectLink,
      attachments?: PromptImage[],
      mentions?: readonly PromptMention[],
    ) =>
      submit('chat', {
        message,
        project,
        mentions,
        attachments: attachments?.length ? attachments : undefined,
      }),
    askBot: (messageId: string, botActorId: string) =>
      submit('chat/ask', { messageId, botActorId }),
    clearChat: async () => {
      await request('chat', undefined, 'DELETE')
      setSentMessageId(undefined)
      await refresh()
    },
    createTask: taskMutations.create,
    edit: taskMutations.edit,
    remove: taskMutations.remove,
    build: (taskId: string, targetId?: string) =>
      runAction(() => taskMutations.start({ taskId, targetId })),
    control: (id: string, command: Control) =>
      submit(`runs/${id}/control`, command),
  }
}
