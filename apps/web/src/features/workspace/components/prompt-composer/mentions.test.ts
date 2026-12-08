import { describe, expect, it } from 'vitest'
import { mentionQuery, mentionsForSend, moveMentions } from './mentions'

describe('mention spans', () => {
  it('does not interpret an email address or a completed preceding word as a query', () => {
    expect(mentionQuery('me@example', 10)).toBeUndefined()
    expect(mentionQuery('@Mux hello', 10)).toBeUndefined()
    expect(mentionQuery('ask @reviewer please', 8)).toEqual({
      start: 4,
      end: 13,
      query: 'rev',
    })
  })

  it('shifts selected mentions outside an edit and removes a modified mention', () => {
    const review = { startOffset: 9, endOffset: 20, mentionedActorId: 'review' }
    const previous = '@Mux and @Review Bot hello'
    const next = '@Mx and @Review Bot hello'
    const moved = moveMentions(previous, next, [
      { startOffset: 0, endOffset: 4, mentionedActorId: 'mux' },
      review,
    ])
    expect(moved).toEqual([{ ...review, startOffset: 8, endOffset: 19 }])
    expect(
      mentionsForSend(next, moved, [{ id: 'review', name: 'Renamed' }]),
    ).toEqual([])
  })
})
