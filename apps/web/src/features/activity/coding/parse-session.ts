export type CodingSessionRow = {
  id: string
  kind: 'user' | 'assistant' | 'step'
  text: string
  label?: string
  failed?: boolean
  record?: string
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export function parseCodingSession(source: string, complete: boolean) {
  const lines = source.split('\n')
  if (!complete) lines.pop()
  return lines.flatMap((line, index): CodingSessionRow[] => {
    if (!line.trim()) return []
    const id = String(index)
    let entry: Record<string, unknown>
    try {
      entry = asRecord(JSON.parse(line))
    } catch {
      return [
        { id, kind: 'step', label: 'Unparsed session record', text: line },
      ]
    }
    const step = (
      label: string,
      text: string,
      failed = false,
    ): CodingSessionRow => ({ id, kind: 'step', label, text, failed })
    const type = typeof entry.type === 'string' ? entry.type : 'Session record'
    if (type !== 'message') return [step(type.replaceAll('_', ' '), line)]

    const message = asRecord(entry.message)
    const role = message.role
    const content =
      typeof message.content === 'string'
        ? [{ type: 'text', text: message.content }]
        : Array.isArray(message.content)
          ? message.content
          : []
    if (role === 'toolResult')
      return [
        {
          ...step(
            typeof message.toolName === 'string'
              ? message.toolName + (message.isError ? ' failed' : ' result')
              : 'Tool result',
            content.every((value) => asRecord(value).type === 'text')
              ? content.map((value) => asRecord(value).text).join('\n') || line
              : line,
            message.isError === true,
          ),
          record: line,
        },
      ]
    if (role !== 'assistant' && role !== 'user')
      return [step(typeof role === 'string' ? role : 'Message', line)]
    const rows = content.map((value, partIndex): CodingSessionRow => {
      const part = asRecord(value)
      const partId = id + ':' + partIndex
      if (part.type === 'text' && typeof part.text === 'string')
        return { id: partId, kind: role, text: part.text }
      if (part.type === 'toolCall')
        return {
          ...step(
            typeof part.name === 'string' ? part.name : 'Tool call',
            JSON.stringify(part.arguments ?? part, null, 2),
          ),
          id: partId,
        }
      return {
        ...step(
          part.type === 'thinking'
            ? 'Recorded thinking'
            : typeof part.type === 'string'
              ? part.type
              : 'Message part',
          part.type === 'thinking' && typeof part.thinking === 'string'
            ? part.thinking
            : JSON.stringify(value),
        ),
        id: partId,
      }
    })
    if (typeof message.errorMessage === 'string')
      rows.push({
        ...step('Model error', message.errorMessage, true),
        id: id + ':error',
      })
    if (!rows.length) return [step(role + ' message', line)]
    rows[0].record = line
    return rows
  })
}
