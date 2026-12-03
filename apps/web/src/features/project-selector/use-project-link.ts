import { useEffect, useState } from 'react'
import { projectLink } from '@mux/protocol'
import type { ProjectLink } from '@mux/protocol'

const empty = { open: false, projectId: '', worktreeId: '' }

export function useProjectLink(workspaceKey: string) {
  const key = `mux:chat-project:${workspaceKey}`
  const [saved, setSaved] = useState({ key, ...empty })
  const selection = saved.key === key ? saved : empty

  useEffect(() => {
    try {
      const value: unknown = JSON.parse(
        window.localStorage.getItem(key) ?? 'null',
      )
      const link = projectLink.safeParse(value)
      setSaved({
        key,
        ...empty,
        ...(link.success ? link.data : {}),
        open:
          link.success &&
          typeof value === 'object' &&
          value !== null &&
          'open' in value &&
          value.open === true,
      })
    } catch {
      setSaved({ key, ...empty })
    }
  }, [key])

  function update(next: typeof empty) {
    setSaved({ key, ...next })
    try {
      const link = projectLink.safeParse(next)
      if (link.success) window.localStorage.setItem(key, JSON.stringify(next))
      else window.localStorage.removeItem(key)
    } catch {
      // Linking still works for this page when storage is unavailable.
    }
  }

  return {
    ...selection,
    toggle: () => update({ ...selection, open: !selection.open }),
    reset: () => update(empty),
    select: (link: ProjectLink) => update({ ...link, open: true }),
  }
}
