import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { SQLInputValue } from 'node:sqlite'
import { drizzle } from 'drizzle-orm/sqlite-proxy'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import * as schema from './schema/schema.ts'

export async function connectDatabase(
  filename: string,
  migrationsFolder?: string,
) {
  const client = new DatabaseSync(filename, { timeout: 5000 })
  client.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON')

  function atomic<T>(operation: () => T) {
    client.exec('BEGIN IMMEDIATE')
    try {
      const result = operation()
      client.exec('COMMIT')
      return result
    } catch (error) {
      client.exec('ROLLBACK')
      throw error
    }
  }

  function execute(sql: string, params: SQLInputValue[], method: string) {
    const statement = client.prepare(sql)
    if (method === 'run') {
      statement.run(...params)
      return { rows: [] }
    }
    statement.setReturnArrays(true)
    // The proxy maps get() from a single array, including undefined for a missing row.
    const rows =
      method === 'get' ? statement.get(...params) : statement.all(...params)
    return { rows: rows as unknown as SQLInputValue[] | undefined }
  }

  const db = drizzle(
    async (...args) => execute(...args) as { rows: SQLInputValue[] },
    async (batch) =>
      atomic(() =>
        batch.map(({ sql, params, method }) => {
          const result = execute(sql, params, method)
          if (method === 'get')
            return { rows: result.rows ? [result.rows] : [] }
          return { rows: result.rows ?? [] }
        }),
      ),
    { schema },
  )

  if (!migrationsFolder) return Object.assign(db, { close: () => client.close() })

  try {
    const migrations = readMigrationFiles({ migrationsFolder })
    // Table rebuilds must preserve dependent rows instead of cascading deletes.
    client.exec('PRAGMA foreign_keys = OFF')
    atomic(() => {
      client.exec(
        'CREATE TABLE IF NOT EXISTS __drizzle_migrations (id INTEGER PRIMARY KEY, hash TEXT NOT NULL, created_at INTEGER NOT NULL)',
      )
      const previous = client
        .prepare(
          'SELECT MAX(created_at) AS applied_at FROM __drizzle_migrations',
        )
        .get()
      const appliedAt = Number(previous?.applied_at ?? 0)
      const mark = client.prepare(
        'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
      )
      for (const migration of migrations) {
        if (migration.folderMillis <= appliedAt) continue
        for (const query of migration.sql) client.exec(query)
        mark.run(migration.hash, migration.folderMillis)
      }
      if (client.prepare('PRAGMA foreign_key_check').get())
        throw new Error('Hub database migration failed its foreign key check.')
    })
    client.exec('PRAGMA foreign_keys = ON')
  } catch (error) {
    client.close()
    throw error
  }
  return Object.assign(db, { close: () => client.close() })
}

let database: Promise<Database> | undefined
export type Database = Awaited<ReturnType<typeof connectDatabase>>

export function getHubDatabase() {
  return (database ??= (async () => {
    const directory = process.env.MUX_HUB_STATE
    if (!directory) throw new Error('Start the Hub with mux hub start.')
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    return connectDatabase(join(directory, 'hub.sqlite'), fileURLToPath(new URL('../../migrations/', import.meta.url)))
  })().catch((error) => {
    database = undefined
    throw error
  }))
}
