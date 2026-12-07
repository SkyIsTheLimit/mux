import { defineChatTables } from '@mux/core/chats/db'
import { actors } from './schema.ts'
import { artifacts, workspaces } from './workspace.ts'

export const {
  chats,
  chatMembers,
  messages,
  messageMentions,
  messageAttachments,
} = defineChatTables({
  workspaceId: () => workspaces.id,
  actorId: () => actors.id,
  artifactId: () => artifacts.id,
})
