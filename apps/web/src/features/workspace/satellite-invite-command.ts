export function satelliteInviteCommand(code: string, origin: string | null) {
  if (!origin || !/^[\w-]{43}$/.test(code)) return ''
  const quoted = "'" + origin.replaceAll("'", "'\\''") + "'"
  return `curl -fsS -H 'Authorization: Bearer ${code}' ${quoted}/api/satellite/install/install.sh | bash -s -- ${quoted} '${code}'`
}
