import { installedPlugins } from './plugins/installed.ts'
import { listBotSkills } from '@mux/bot-runtime/storage'
import { readBotConfiguration } from './db/bot-runs.server.ts'
import type { Database } from './db/local.server.ts'
import { botConfigurations } from './db/schema/schema.ts'
import type { WorkspaceIdentity } from './db/workspace.server.ts'
import { GatewayRejected } from './gateway.server.ts'

export function createBotSkills(
  db: Database,
  { workspaceId, botId }: WorkspaceIdentity,
) {
  async function read() {
    const bot = await readBotConfiguration(db, workspaceId, botId)
    if (!bot) throw new GatewayRejected('Bot configuration not found.', 404)
    const skills = await listBotSkills(
      botId,
      bot.presetKey,
      bot.configuration.skillIds,
      (await installedPlugins()).flatMap((plugin) => plugin.skillFiles),
    )
    return { skills, configuration: bot.configuration }
  }

  return {
    list: async () => (await read()).skills,
    async set(id: string, enabled: boolean) {
      const { skills, configuration } = await read()
      const skill = skills.find((item) => item.id === id)
      if (!skill)
        throw new GatewayRejected('Skill not found for this bot.', 404)
      if (skill.source === 'builtin')
        throw new GatewayRejected(
          'Built-in skills are required by this bot.',
          409,
        )
      if (skill.enabled === enabled) return
      const ids = new Set(configuration.skillIds)
      if (enabled) ids.add(id)
      else ids.delete(id)
      await db.insert(botConfigurations).values({
        ...configuration,
        version: configuration.version + 1,
        skillIds: [...ids],
      })
    },
  }
}
