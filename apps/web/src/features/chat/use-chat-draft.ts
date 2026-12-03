import { useMemo, useSyncExternalStore } from 'react'
import { messageMentions } from '@mux/protocol'
import type { MessageMention } from '@mux/protocol'

type Draft = { text: string; mentions: readonly MessageMention[] }

const emptyDraft: Draft = { text: '', mentions: [] }

function decode(raw: string): Draft {
  if (!raw) return emptyDraft
  try {
    const { text, mentions } = JSON.parse(raw) as {
      text?: unknown
      mentions?: unknown
    }
    const parsed = messageMentions.safeParse(mentions)
    return typeof text === 'string' && parsed.success
      ? { text, mentions: parsed.data }
      : emptyDraft
  } catch {
    return emptyDraft
  }
}

function createDraftStore(workspaceKey: string) {
  // Each workspace has one Mux chat, shared by all of its projects.
  const key = `mux:chat-draft-v2:${workspaceKey}`
  const legacyKey = `mux:chat-draft:${workspaceKey}`
  const listeners = new Set<() => void>()
  let fallback: string | undefined

  function read() {
    if (fallback !== undefined) return fallback
    try {
      const current = window.localStorage.getItem(key)
      if (current !== null) return current
      const text = window.localStorage.getItem(legacyKey)
      return text === null ? '' : JSON.stringify({ text, mentions: [] })
    } catch {
      return ''
    }
  }

  function write(text: string, mentions: readonly MessageMention[] = []) {
    const raw = text ? JSON.stringify({ text, mentions }) : ''
    try {
      window.localStorage.removeItem(legacyKey)
      if (raw) window.localStorage.setItem(key, raw)
      else window.localStorage.removeItem(key)
      fallback = undefined
    } catch {
      // Keep the composer usable if browser storage is unavailable.
      fallback = raw
    }
    for (const listener of listeners) listener()
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === legacyKey || event.key === null)
        listener()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  }

  return { read, write, subscribe }
}

export function useChatDraft(workspaceKey: string) {
  const store = useMemo(() => createDraftStore(workspaceKey), [workspaceKey])
  const raw = useSyncExternalStore(store.subscribe, store.read, () => '')
  const draft = useMemo(() => decode(raw), [raw])

  return {
    draft: draft.text,
    draftMentions: draft.mentions,
    setDraft: store.write,
    clearSentDraft: () => {
      // Sending is async; don't erase edits made while awaiting confirmation.
      if (store.read() === raw) store.write('')
    },
  }
}
