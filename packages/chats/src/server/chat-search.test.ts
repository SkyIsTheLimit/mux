import { deepStrictEqual } from 'node:assert/strict'
import { test } from 'node:test'
import { fuzzyChatSearch } from './chat-search.ts'

test('ranks exact matches ahead of prefixes and typos', () => {
  const items = ['Deployment', 'Deplox', 'Deploy', 'Design']

  deepStrictEqual(
    fuzzyChatSearch('deploy', items, (item) => item),
    ['Deploy', 'Deployment', 'Deplox'],
  )
  deepStrictEqual(
    fuzzyChatSearch('!?', items, (item) => item),
    [],
  )
})
