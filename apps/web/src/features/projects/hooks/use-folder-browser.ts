import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { folderEntry, folderListing, folderName } from '@mux/protocol'
import type { FolderListing } from '@mux/protocol'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'

type FolderState = {
  machineId?: string
  path?: string
  selected?: string
  created?: string
  name?: string
  creating?: boolean
  error?: string
}

export function useFolderBrowser(machineId?: string) {
  const { workspaceKey, request } = useWorkspaceClient()
  const client = useQueryClient()
  const [state, setState] = useState<FolderState>({ machineId })
  const active = state.machineId === machineId ? state : { machineId }
  if (active !== state) setState(active)
  const { path, selected, name, creating, error } = active
  const queryKey = ['machine-folders', workspaceKey, machineId, path]
  const folders = useQuery({
    queryKey,
    enabled: Boolean(machineId),
    queryFn: async ({ signal }) => {
      if (!machineId) throw new Error('Choose a Satellite.')
      const query = new URLSearchParams({ machineId })
      if (path) query.set('path', path)
      return folderListing.parse(
        await request('folders?' + query, undefined, 'GET', signal),
      )
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const listing = folders.data
  const ready = listing && !folders.isError && !folders.isFetching
  const target = ready ? selected || listing.path : undefined

  async function create() {
    if (!machineId || !ready || creating || name === undefined) return
    if (!folderName.safeParse(name).success) {
      setState({
        ...active,
        error: 'Enter a single valid folder name without a leading dot.',
      })
      return
    }
    const pending = { ...active, creating: true, error: undefined }
    setState(pending)
    try {
      const child = folderEntry.parse(
        await request('folders', { machineId, path: listing.path, name }),
      )
      const updated = client.setQueryData<FolderListing>(queryKey, (latest) => {
        if (latest?.path !== listing.path) return undefined
        return {
          ...latest,
          folders: [
            child,
            ...latest.folders.filter((item) => item.path !== child.path),
          ],
        }
      })
      // The cache belongs to the Satellite, but only the initiating visit may select the child.
      setState((current) =>
        current !== pending
          ? current
          : updated
            ? { machineId, path, selected: child.path, created: child.path }
            : {
                machineId,
                path,
                error: 'The parent folder changed. Check the folder list.',
              },
      )
    } catch (cause) {
      setState((current) =>
        current !== pending
          ? current
          : {
              ...active,
              error:
                cause instanceof Error
                  ? cause.message
                  : 'Could not create folder.',
            },
      )
    }
  }

  return {
    ...active,
    folders,
    ready,
    target,
    message: error || folders.error?.message,
    browse: (next?: string) => setState({ machineId, path: next }),
    select: (value?: string) =>
      setState({ ...active, selected: value, error: undefined }),
    editName: (value?: string) =>
      setState({ ...active, name: value, error: undefined }),
    setError: (value: string) => setState({ ...active, error: value }),
    create,
  }
}
