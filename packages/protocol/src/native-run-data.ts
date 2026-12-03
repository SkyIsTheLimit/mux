// Native run stores are machine-local, including when offered as a renamed artifact.
export function isNativeRunData(bytes: Uint8Array) {
  const decoder = new TextDecoder()
  if (decoder.decode(bytes.subarray(0, 16)) === 'SQLite format 3\0') {
    return decoder.decode(bytes).includes('mastra_ai_spans')
  }
  if (bytes[0] !== 123) return false
  const newline = bytes.indexOf(10)
  try {
    const header = JSON.parse(
      decoder.decode(newline < 0 ? bytes : bytes.subarray(0, newline)),
    )
    return (
      header?.type === 'session' &&
      typeof header.id === 'string' &&
      typeof header.cwd === 'string'
    )
  } catch {
    return false
  }
}
