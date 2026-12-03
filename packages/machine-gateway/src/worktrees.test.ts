import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverWorktrees } from './projects/worktrees.ts'

test('a folder is one worktree, and Git adds real linked worktrees', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'mux-worktrees-')))
  try {
    const main = join(root, 'main')
    const linked = join(root, 'feature folder')
    mkdirSync(main)
    const git = (...args: string[]) => execFileSync('git', ['-C', main, ...args], { stdio: 'ignore' })
    assert.deepEqual(discoverWorktrees(main), [main])
    git('init')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', 'Initial')
    assert.deepEqual(discoverWorktrees(main), [main])
    git('worktree', 'add', '-b', 'feature', linked)
    assert.deepEqual(discoverWorktrees(main), [main, linked])
  } finally { rmSync(root, { recursive: true, force: true }) }
})
