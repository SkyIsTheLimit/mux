import type { MessageMention } from '@mux/protocol'

export type MentionOption = { id: string; name: string }

export type PromptMention = MessageMention

export function mentionQuery(value: string, caret: number) {
  const query = value.slice(0, caret).match(/(?:^|[\s([{])@([^\s@]*)$/u)
  if (!query) return
  return {
    start: caret - query[1].length - 1,
    end: caret + (value.slice(caret).match(/^[^\s@]*/u)?.[0].length ?? 0),
    query: query[1],
  }
}

export function moveMentions(
  previous: string,
  next: string,
  mentions: readonly PromptMention[],
) {
  if (previous === next || mentions.length === 0) return mentions
  let start = 0
  while (
    start < Math.min(previous.length, next.length) &&
    previous[start] === next[start]
  )
    start++
  let previousEnd = previous.length
  let nextEnd = next.length
  while (
    previousEnd > start &&
    nextEnd > start &&
    previous[previousEnd - 1] === next[nextEnd - 1]
  ) {
    previousEnd--
    nextEnd--
  }
  return shiftMentions(mentions, start, previousEnd, nextEnd - previousEnd)
}

export function shiftMentions(
  mentions: readonly PromptMention[],
  start: number,
  end: number,
  shift: number,
) {
  return mentions.flatMap((mention) => {
    if (mention.endOffset <= start) return [mention]
    if (mention.startOffset < end) return []
    return [
      {
        ...mention,
        startOffset: mention.startOffset + shift,
        endOffset: mention.endOffset + shift,
      },
    ]
  })
}

export function mentionsForSend(
  value: string,
  mentions: readonly PromptMention[],
  options: readonly MentionOption[],
) {
  const leadingSpace = value.length - value.trimStart().length
  const contentEnd = value.trimEnd().length
  return mentions.flatMap((mention) => {
    const option = options.find(({ id }) => id === mention.mentionedActorId)
    if (
      !option ||
      mention.startOffset < leadingSpace ||
      mention.endOffset > contentEnd ||
      value.slice(mention.startOffset, mention.endOffset) !== '@' + option.name
    )
      return []
    return [
      {
        ...mention,
        startOffset: mention.startOffset - leadingSpace,
        endOffset: mention.endOffset - leadingSpace,
      },
    ]
  })
}
