import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

export async function withPrompt<T>(
  operation: (
    ask: (label: string, secret?: boolean) => Promise<string>,
  ) => Promise<T>,
) {
  let muted = false
  const output = new Writable({
    write(chunk, _, callback) {
      if (!muted) process.stderr.write(chunk)
      callback()
    },
  })
  const readline = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY),
  })
  const lines = process.stdin.isTTY
    ? undefined
    : readline[Symbol.asyncIterator]()
  try {
    return await operation(async (label, secret) => {
      if (lines) {
        process.stderr.write(label)
        const answer = await lines.next()
        if (answer.done) throw new Error('Setup cancelled.')
        return answer.value.trim()
      }
      if (!secret) return (await readline.question(label)).trim()
      process.stderr.write(label)
      muted = true
      try {
        return await readline.question('')
      } finally {
        muted = false
        process.stderr.write('\n')
      }
    })
  } finally {
    readline.close()
  }
}
