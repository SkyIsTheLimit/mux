import { useState } from 'react'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { folderListing, machine } from '@mux/protocol'
import { createTaskActions } from '@/features/tasks'
import type { Control, Machine, ProjectLink, PromptImage } from '@mux/protocol'

import type { PromptMention } from '@/features/prompt-composer/mentions'

export function useMachine(initialConnection?: Machine) {
  const request = useWorkspaceRequest()
  const queryClient = useQueryClient()
  const queryKey = ['machine'] as const
  const {
    data: connection,
    error,
    isPending: loading,
  } = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      machine.parse(await request('', undefined, 'GET', signal)),
    initialData: initialConnection,
    retry: false,
    staleTime: 1500,
    refetchInterval: 1500,
  })
  const online = !error && (connection?.online ?? Boolean(connection))
  const [actionError, setActionError] = useState('')
  const [sending, setSending] = useState(false)
  const [sendingChat, setSendingChat] = useState(false)
  const [sentMessageId, setSentMessageId] = useState<string>()
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  async function submit(path: string, body: object, method = 'POST') {
    setSending(true)
    if (path === 'chat') setSendingChat(true)
    setActionError('')
    try {
      const result = await request(path, body, method)
      if (path === 'chat' && typeof result?.messageId === 'string') {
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
      if (path === 'chat') setSendingChat(false)
    }
  }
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
      queryClient.fetchQuery({
        queryKey: ['machine-folders', machineId, path],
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
    ...createTaskActions({ request, refresh, submit }),
    control: (id: string, command: Control) =>
      submit(`runs/${id}/control`, command),
  }
}
