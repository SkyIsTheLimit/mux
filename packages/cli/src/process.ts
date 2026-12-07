import { fork, spawn } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, rmSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createHubEventStreams } from './hub-events.ts'
import { stateDirectory } from './state.ts'
import type { Role } from './state.ts'

export function privateDirectory(role: Role) {
  const directory = stateDirectory(role)
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const info = lstatSync(directory)
  if (
    !info.isDirectory() ||
    info.uid !== process.getuid?.() ||
    (info.mode & 0o077) !== 0
  )
    throw new Error(
      'Mux requires a state directory owned by you with mode 0700.',
    )
  return directory
}

function control(role: Role, method: 'GET' | 'POST', path = '/') {
  return new Promise<string | undefined>((resolve, reject) => {
    const req = request(
      {
        socketPath: join(stateDirectory(role), 'control.sock'),
        method,
        path,
        agent: false,
        signal: AbortSignal.timeout(8000),
      },
      (res) => {
        res.setEncoding('utf8')
        let body = ''
        res.on('data', (chunk: string) => {
          body += chunk
        })
        res.on('end', () => {
          if (res.statusCode === 200) resolve(body)
          else if (res.statusCode === 404) resolve(undefined)
          else if (method === 'POST')
            reject(new Error('Stop failed. Check the Mux service log.'))
          else reject(new Error('Could not read connected Satellites.'))
        })
        res.on('error', reject)
      },
    )
    req.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED')
        resolve(undefined)
      else reject(error)
    })
    req.end()
  })
}

export const processStatus = (role: Role) => control(role, 'GET')
export const stopProcess = (role: Role) => control(role, 'POST')

export async function restartProcess(role: Role) {
  await stopProcess(role)
  const filename = join(stateDirectory(role), 'service.lock')
  if (existsSync(filename)) {
    const lock = new DatabaseSync(filename, { timeout: 0 })
    try {
      const deadline = Date.now() + 8000
      for (;;) {
        try {
          // The stop response can arrive before the daemon releases its lock.
          lock.exec('BEGIN IMMEDIATE')
          lock.exec('ROLLBACK')
          break
        } catch (error) {
          if ((error as { errcode?: number }).errcode !== 5) throw error
          if (Date.now() >= deadline)
            throw new Error(`The Mux ${role} did not stop. Check its service log.`)
          await delay(50)
        }
      }
    } finally {
      lock.close()
    }
  }
  return startProcess(role)
}

export async function connectedSatellites() {
  const response = await control('hub', 'GET', '/satellites')
  return response === undefined ? undefined : (JSON.parse(response) as string[])
}

export async function startProcess(role: Role) {
  const status = await processStatus(role)
  if (status) return status
  const directory = privateDirectory(role)
  const log = openSync(join(directory, 'service.log'), 'a', 0o600)
  const entry = fileURLToPath(new URL('./daemon.ts', import.meta.url))
  if (role === 'satellite' && process.env.MUX_CLI_DEV === '1') {
    // Node's watch supervisor needs to outlive the CLI's IPC connection.
    const watcher = spawn(
      process.execPath,
      ['--watch', entry, role, '--managed-watch'],
      { detached: true, stdio: ['ignore', log, log] },
    )
    closeSync(log)
    watcher.unref()
    for (let attempt = 0; attempt < 80; attempt += 1) {
      if (watcher.exitCode !== null || watcher.signalCode !== null) break
      const status = await processStatus(role)
      if (status) return status
      await delay(100)
    }
    watcher.kill()
    throw new Error(
      'Dev Satellite did not start. Check ' + join(directory, 'service.log'),
    )
  }
  const child = fork(entry, [role], {
    detached: true,
    stdio: ['ignore', log, log, 'ipc'],
    execArgv: [],
  })
  closeSync(log)
  const timeout = new AbortController()
  const ready = await Promise.race([
    once(child, 'message').then(([result]) => result as { error?: string }),
    once(child, 'exit').then(() => ({
      error:
        'Mux stopped during startup. Check ' + join(directory, 'service.log'),
    })),
    delay(
      20_000,
      { error: 'Mux startup timed out.' },
      { ref: false, signal: timeout.signal },
    ).then((result) => {
      child.kill()
      return result
    }),
  ]).finally(() => timeout.abort())
  if (child.connected) child.disconnect()
  child.unref()
  if (ready.error) throw new Error(ready.error)
  return (await processStatus(role)) ?? 'Started'
}

export async function manageProcess(
  role: Role,
  start: (
    directory: string,
    signal: AbortSignal,
  ) => Promise<{
    status: () => string
    stop: () => Promise<void>
    connectedSatellites?: () => Promise<string[]>
    exited?: Promise<unknown>
  }>,
  watched = false,
) {
  const directory = privateDirectory(role)
  const lock = new DatabaseSync(join(directory, 'service.lock'), {
    timeout: 100,
  })
  lock.exec('BEGIN IMMEDIATE')
  const socketPath = join(directory, 'control.sock')
  rmSync(socketPath, { force: true })
  const startup = new AbortController()
  const abortStartup = () => startup.abort()
  process.once('SIGTERM', abortStartup)
  process.once('SIGINT', abortStartup)
  const service = await start(directory, startup.signal)
  let stopping: Promise<void> | undefined
  let stopRequested = false
  const eventStreams = role === 'hub' ? createHubEventStreams() : undefined
  const server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/events' && eventStreams) {
      eventStreams.open(res)
      return
    }
    if (
      role === 'hub' &&
      req.method === 'GET' &&
      req.url === '/satellites' &&
      service.connectedSatellites
    ) {
      void service.connectedSatellites().then(
        (names) =>
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify(names)),
        () => res.writeHead(500).end(),
      )
      return
    }
    if (req.url !== '/') {
      res.writeHead(404).end()
      return
    }
    if (req.method === 'GET') res.end(service.status())
    else if (req.method === 'POST') {
      stopRequested = true
      void stop().then(
        () => res.end('Stopped'),
        () => res.writeHead(500).end('Stop failed. Check the Mux service log.'),
      )
    } else res.writeHead(405).end()
  })
  function stop() {
    return (stopping ??= service.stop().finally(() => {
      eventStreams?.close()
      server.close(() => {
        lock.close()
        if (watched && stopRequested) process.kill(process.ppid, 'SIGTERM')
        process.exit(0)
      })
    }))
  }
  server.listen(socketPath)
  await once(server, 'listening')
  process.removeListener('SIGTERM', abortStartup)
  process.removeListener('SIGINT', abortStartup)
  process.once('SIGTERM', () => void stop())
  process.once('SIGINT', () => void stop())
  if (startup.signal.aborted) {
    await stop()
    throw startup.signal.reason
  }
  const onChildExit = () => {
    if (stopping) return
    console.error(
      'A Hub process exited unexpectedly. Run mux hub start to recover.',
    )
    void stop()
  }
  void service.exited?.then(onChildExit, onChildExit)
}
