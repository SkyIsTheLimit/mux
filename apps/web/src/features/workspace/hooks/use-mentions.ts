import { useId, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import {
  mentionQuery,
  mentionsForSend,
  moveMentions,
  shiftMentions,
} from '../components/prompt-composer/mentions'
import type {
  MentionOption,
  PromptMention,
} from '../components/prompt-composer/mentions'

export function useMentions({
  value,
  options,
  draftMentions,
  textarea,
  onChange,
}: {
  value: string
  options: readonly MentionOption[]
  draftMentions?: readonly PromptMention[]
  textarea: RefObject<HTMLTextAreaElement | null>
  onChange: (value: string, mentions: readonly PromptMention[]) => void
}) {
  const listId = useId()
  const [selected, setSelected] = useState<{
    value: string
    mentions: readonly PromptMention[]
  }>()
  const [caret, setCaret] = useState<number>()
  const [index, setIndex] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const mentions =
    draftMentions ?? (selected?.value === value ? selected.mentions : [])
  const passedMentions = mentionsForSend(value, mentions, options)

  function save(next: string, nextMentions: readonly PromptMention[]) {
    if (draftMentions === undefined)
      setSelected({ value: next, mentions: nextMentions })
    onChange(next, nextMentions)
  }
  const query =
    !dismissed && options.length && mentions.length < 32 && caret !== undefined
      ? mentionQuery(value, caret)
      : undefined
  const matches =
    query &&
    !mentions.some(
      ({ startOffset, endOffset }) =>
        query.start >= startOffset && query.start < endOffset,
    )
      ? options.filter(({ name }) =>
          name.toLowerCase().includes(query.query.toLowerCase()),
        )
      : []
  const active = Math.min(index, matches.length - 1)

  function updateSelection(element: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = element
    setCaret(selectionStart === selectionEnd ? selectionStart : undefined)
  }

  function change(element: HTMLTextAreaElement) {
    const next = element.value
    setIndex(0)
    setDismissed(false)
    updateSelection(element)
    save(next, moveMentions(value, next, mentions))
  }

  function select(option: MentionOption) {
    if (!query) return
    const before = value.slice(0, query.start)
    const label = '@' + option.name
    const after = value.slice(query.end)
    const space = /^\s/u.test(after) ? '' : ' '
    const next = before + label + space + after
    if (next.length > 8000) return
    const remaining = shiftMentions(
      mentions,
      query.start,
      query.end,
      next.length - value.length,
    )
    const offset = before.length + label.length
    save(
      next,
      [
        ...remaining,
        {
          startOffset: before.length,
          endOffset: offset,
          mentionedActorId: option.id,
        },
      ].sort((left, right) => left.startOffset - right.startOffset),
    )
    setCaret(offset + 1)
    setDismissed(true)
    // The controlled textarea must commit its new value before moving the caret.
    requestAnimationFrame(() => {
      const field = textarea.current
      if (field?.value !== next) return
      field.focus({ preventScroll: true })
      field.setSelectionRange(offset + 1, offset + 1)
    })
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!matches.length || event.nativeEvent.isComposing) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const next = (active + direction + matches.length) % matches.length
      setIndex(next)
      document
        .getElementById(listId + '-' + next)
        ?.scrollIntoView({ block: 'nearest' })
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setDismissed(true)
      return true
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      const option = matches[active]
      event.preventDefault()
      select(option)
      return true
    }
    return false
  }

  return {
    listId,
    matches,
    active,
    passedMentions,
    hasUnavailableMentions: passedMentions.length !== mentions.length,
    change,
    updateSelection,
    close: () => setCaret(undefined),
    handleKey,
    select,
  }
}
