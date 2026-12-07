import { deepStrictEqual, strictEqual } from 'node:assert/strict'
import { test } from 'node:test'
import { getTableConfig, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { defineChatTables } from '../schema/index.ts'

test('chat schema uses host references and enforces author membership', () => {
  const workspaces = sqliteTable('host_workspaces', { id: text().primaryKey() })
  const people = sqliteTable('host_people', { id: text().primaryKey() })
  const files = sqliteTable('host_files', { id: text().primaryKey() })
  const tables = defineChatTables({
    workspaceId: () => workspaces.id,
    actorId: () => people.id,
    artifactId: () => files.id,
  })

  strictEqual(
    getTableConfig(tables.chats).foreignKeys[0].reference().foreignTable,
    workspaces,
  )
  strictEqual(
    getTableConfig(tables.messageMentions).foreignKeys[1].reference()
      .foreignTable,
    people,
  )
  const attachment = getTableConfig(tables.messageAttachments).foreignKeys.find(
    (key) => key.reference().foreignTable === files,
  )
  strictEqual(attachment?.onDelete, 'cascade')
  const author = getTableConfig(tables.messages)
    .foreignKeys.map((key) => key.reference())
    .find((key) => key.foreignTable === tables.chatMembers)
  deepStrictEqual(
    author?.columns.map(({ name }) => name),
    ['chat_id', 'author_actor_id'],
  )
  deepStrictEqual(
    author?.foreignColumns.map(({ name }) => name),
    ['chat_id', 'actor_id'],
  )
})
