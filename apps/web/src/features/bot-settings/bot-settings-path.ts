export function botSettingsPath(
  section: 'profile' | 'instructions' | 'skills',
  botId?: string,
) {
  const path = `bot/${section}`
  return botId ? `${path}?botId=${encodeURIComponent(botId)}` : path
}
