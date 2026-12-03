import { expect, it } from 'vitest'
import { readAppearance } from './theme'

it('defaults to dark Duality and restores only supported appearance choices', () => {
  expect(readAppearance(undefined)).toEqual({ theme: 'duality', mode: 'dark' })
  expect(readAppearance('sage-garden.light')).toEqual({
    theme: 'sage-garden',
    mode: 'light',
  })
  expect(readAppearance('graphite.dark')).toEqual({
    theme: 'graphite',
    mode: 'dark',
  })
  expect(readAppearance('mono.system')).toEqual({
    theme: 'mono',
    mode: 'system',
  })
  expect(readAppearance('constructor.invalid')).toEqual({
    theme: 'duality',
    mode: 'dark',
  })
})
