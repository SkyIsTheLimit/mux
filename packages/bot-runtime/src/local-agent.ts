import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Agent } from '@mastra/core/agent'
import { Mastra } from '@mastra/core/mastra'
import { LibSQLStore } from '@mastra/libsql'
import { MastraStorageExporter, Observability } from '@mastra/observability'
import { botDirectory } from './bot-files.ts'

export function createLocalObservability() {
  return new Observability({
    configs: {
      local: {
        serviceName: 'mux',
        exporters: [
          new MastraStorageExporter({
            customSpanFormatter: (span) => ({
              ...span,
              input: undefined,
              output: undefined,
            }),
          }),
        ],
      },
    },
  })
}

export async function createLocalAgent(
  botId: string,
  model: ConstructorParameters<typeof Agent>[0]['model'],
  instructions: string,
) {
  const directory = botDirectory(botId)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const storage = new LibSQLStore({
    id: botId,
    url: pathToFileURL(join(directory, 'bot.db')).href,
  })
  const observability = createLocalObservability()
  const mastra = new Mastra({
    agents: { mux: new Agent({ id: botId, name: 'Mux', instructions, model }) },
    storage,
    observability,
  })
  return { agent: mastra.getAgent('mux'), observability }
}
