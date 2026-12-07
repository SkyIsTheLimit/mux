import { expect, it } from 'vitest'
import { formatUpdatedAt } from '@mux/core/tasks/components'

it('uses a fixed label until one minute has elapsed', () => {
  const now = 120_000
  expect(formatUpdatedAt(now, now)).toBe('A few seconds ago')
  expect(formatUpdatedAt(now - 59_999, now)).toBe('A few seconds ago')
  expect(formatUpdatedAt(now - 60_000, now)).toBe('1 minute ago')
})
