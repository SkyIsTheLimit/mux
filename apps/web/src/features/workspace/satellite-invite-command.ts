export function satelliteInviteCommand(
  page: URL,
  configuredOrigin: string | null,
  port: number | null,
) {
  const code = page.hash.slice(1)
  if (!/^[\w-]{43}$/.test(code)) return ''
  const origin =
    configuredOrigin ??
    (page.protocol === 'http:' && port
      ? `http://${page.hostname}:${port}`
      : null)
  if (!origin) return ''
  const quoted = "'" + origin.replaceAll("'", "'\\''") + "'"
  return `curl -fsS -H 'Authorization: Bearer ${code}' ${quoted}/api/satellite/install/install.sh | bash -s -- ${quoted} '${code}'`
}
