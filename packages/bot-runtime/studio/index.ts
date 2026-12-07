import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Agent } from '@mastra/core/agent'
import { Mastra } from '@mastra/core/mastra'
import { LibSQLStore } from '@mastra/libsql'
import { createLocalObservability } from '../src/local-agent.ts'

const directory = process.env.MUX_STUDIO_SNAPSHOT
if (!directory) throw new Error('Start Studio through the bot-runtime studio script.')

const { id, name, model, instructions } = JSON.parse(
  readFileSync(join(directory, 'bot.json'), 'utf8'),
) as { id: string; name: string; model: ConstructorParameters<typeof Agent>[0]['model']; instructions: string }

export const mastra = new Mastra({
  agents: { mux: new Agent({ id, name, model, instructions }) },
  storage: new LibSQLStore({
    id,
    url: pathToFileURL(join(directory, 'bot.db')).href,
  }),
  observability: createLocalObservability(),
  server: { host: '127.0.0.1', port: 4111, cors: false },
})
