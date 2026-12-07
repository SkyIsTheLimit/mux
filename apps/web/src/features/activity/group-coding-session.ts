import type { CodingSessionRow } from './parse-coding-session'

type Group = { id: string; kind: 'group'; steps: CodingSessionRow[] }

export function groupCodingSession(rows: CodingSessionRow[]) {
  const firstMessage = rows.findIndex((row) => row.kind !== 'step')
  // Lead with the prompt; keep session headers inspectable in the following trace.
  const ordered =
    firstMessage > 0 && rows[firstMessage].kind === 'user'
      ? [
          rows[firstMessage],
          ...rows.slice(0, firstMessage),
          ...rows.slice(firstMessage + 1),
        ]
      : rows
  const groups: Array<CodingSessionRow | Group> = []
  for (const row of ordered) {
    if (row.kind !== 'step') {
      groups.push(row)
      continue
    }
    const previous = groups.at(-1)
    // Bound each group so a long uninterrupted trace still virtualizes.
    if (previous?.kind === 'group' && previous.steps.length < 12)
      previous.steps.push(row)
    else groups.push({ kind: 'group', id: row.id, steps: [row] })
  }
  return groups
}
