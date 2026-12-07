import { readFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { botDirectory, muxInstructions } from '../src/bot-files.ts'

function selectBot(botId?: string) {
  const hubDirectory = dirname(dirname(botDirectory('mux')))
  const db = new DatabaseSync(join(hubDirectory, 'hub.sqlite'), {
    readOnly: true,
    timeout: 5000,
  })
  try {
    const id = botId ?? db.prepare(
      'SELECT bot_actor_id FROM bot_runs ORDER BY started_at DESC LIMIT 1',
    ).get()?.bot_actor_id
    if (typeof id !== 'string') throw new Error('No bot runs found. Pass a bot ID to open Studio.')

    const row = db.prepare(`
      SELECT b.name, c.model
      FROM bots b
      JOIN bot_configurations c ON c.bot_actor_id = b.actor_id
      WHERE b.actor_id = ?
      ORDER BY c.version DESC LIMIT 1
    `).get(id)
    if (typeof row?.name !== 'string' || typeof row.model !== 'string')
      throw new Error('No configuration found for the selected bot.')
    return { id, name: row.name, model: row.model }
  } finally {
    db.close()
  }
}

export async function snapshotBot(destination: string, botId?: string) {
  const bot = selectBot(botId)
  const directory = botDirectory(bot.id)
  const filename = join(destination, 'bot.db')
  const source = join(directory, 'bot.db')
  const hasTraces = await stat(source).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
      return false
    },
  )
  if (hasTraces) {
    const db = new DatabaseSync(source, { readOnly: true, timeout: 5000 })
    try {
      await backup(db, filename)
    } finally {
      db.close()
    }
  }

  const instructions = await readFile(join(directory, 'INSTRUCTIONS.md'), 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
      return muxInstructions
    },
  )
  return { ...bot, instructions, hasTraces }
}
