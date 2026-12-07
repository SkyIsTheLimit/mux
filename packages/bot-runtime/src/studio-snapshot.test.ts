import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { snapshotBot } from '../studio/snapshot.ts'

test('Studio selects the latest bot and snapshots WAL changes without writing to the source', async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'mux-studio-test-'))
  t.after(() => rm(state, { recursive: true, force: true }))
  const saved = process.env.MUX_HUB_STATE
  process.env.MUX_HUB_STATE = state
  t.after(() => {
    if (saved === undefined) delete process.env.MUX_HUB_STATE
    else process.env.MUX_HUB_STATE = saved
  })

  const botDirectory = join(state, 'bots', 'fixture')
  const snapshotDirectory = join(state, 'snapshot')
  await mkdir(botDirectory, { recursive: true })
  await mkdir(snapshotDirectory)
  await writeFile(join(botDirectory, 'INSTRUCTIONS.md'), 'Fixture instructions')
  const hub = new DatabaseSync(join(state, 'hub.sqlite'))
  t.after(() => hub.close())
  hub.exec(`
    CREATE TABLE bot_runs (bot_actor_id TEXT, started_at INTEGER);
    CREATE TABLE bots (actor_id TEXT, name TEXT);
    CREATE TABLE bot_configurations (bot_actor_id TEXT, model TEXT, version INTEGER);
    INSERT INTO bot_runs VALUES ('fixture', 2), ('different-bot', 1);
    INSERT INTO bots VALUES ('fixture', 'Fixture');
    INSERT INTO bot_configurations VALUES
      ('fixture', 'openai/old', 1), ('fixture', 'openai/current', 2);
  `)
  const source = new DatabaseSync(join(botDirectory, 'bot.db'))
  t.after(() => source.close())
  source.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE traces (name TEXT);
    INSERT INTO traces VALUES ('Existing trace');
  `)

  assert.deepEqual(await snapshotBot(snapshotDirectory), {
    id: 'fixture',
    name: 'Fixture',
    model: 'openai/current',
    instructions: 'Fixture instructions',
    hasTraces: true,
  })
  const snapshot = new DatabaseSync(join(snapshotDirectory, 'bot.db'))
  t.after(() => snapshot.close())
  assert.equal(snapshot.prepare('SELECT name FROM traces').get()?.name, 'Existing trace')
  snapshot.exec("INSERT INTO traces VALUES ('Studio-only trace')")
  assert.equal(source.prepare('SELECT count(*) AS count FROM traces').get()?.count, 1)
  assert.equal(await readFile(join(botDirectory, 'INSTRUCTIONS.md'), 'utf8'), 'Fixture instructions')
})
