import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { drizzle } from 'drizzle-orm/sqlite-proxy'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { createTaskSchema } from '../db/index.ts'
import { createTaskStore } from './index.ts'

test('task writes are scoped to the owning workspace', async () => {
  const client = new DatabaseSync(':memory:')
  try {
    client.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE scopes (id text PRIMARY KEY);
      INSERT INTO scopes VALUES ('home'), ('other');
      CREATE TABLE tasks (
        id text PRIMARY KEY,
        workspaceId text NOT NULL REFERENCES scopes(id),
        title text NOT NULL,
        description text NOT NULL,
        updated_at integer NOT NULL DEFAULT 0,
        status text NOT NULL
      );
    `)
    const scopes = sqliteTable('scopes', { id: text().primaryKey() })
    const tasks = createTaskSchema(() => scopes.id)
    const db = drizzle(async (sql, params, method) => {
      const statement = client.prepare(sql)
      statement.setReturnArrays(true)
      if (method === 'run') {
        statement.run(...params)
        return { rows: [] }
      }
      return {
        rows: (method === 'get'
          ? statement.get(...params)
          : statement.all(...params)) as unknown[],
      }
    })
    const store = createTaskStore(db, tasks)
    const task = {
      id: 'task',
      workspaceId: 'home',
      title: 'Write tests',
      description: '',
      updatedAt: 1,
    }
    await store.insert(task)
    assert.equal(await store.readStatus('home', task.id), 'todo')
    assert.equal(await store.readStatus('other', task.id), undefined)
    const edit = {
      title: 'Tests written',
      description: '',
      status: 'completed' as const,
      updatedAt: 2,
    }
    assert.deepEqual(await store.update('other', task.id, edit), [])
    await store.remove('other', task.id)
    assert.equal(await store.readStatus('home', task.id), 'todo')
    assert.deepEqual(await store.update('home', task.id, edit), [
      { id: task.id },
    ])
    assert.equal(await store.readStatus('home', task.id), 'completed')
    await store.remove('home', task.id)
    assert.equal(await store.readStatus('home', task.id), undefined)
  } finally {
    client.close()
  }
})
