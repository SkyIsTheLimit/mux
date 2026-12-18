import { localFolderPath } from '@mux/protocol'
import { mkdir, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

export async function resolveDirectory(path: string) {
  if (!isAbsolute(path)) throw new Error('Choose an absolute folder path.')
  const directory = await realpath(path)
  if (!(await stat(directory)).isDirectory()) throw new Error('Choose an existing folder.')
  return directory
}

export async function createFolder(path: string, name: string) {
  const directory = await resolveDirectory(path)
  const child = localFolderPath.parse(join(directory, name))
  if (dirname(child) !== directory) throw new Error('Choose a child folder.')
  await mkdir(child)
  return { name, path: child }
}

export async function listFolders(path = homedir()) {
  const directory = await resolveDirectory(path)
  const entries = await readdir(directory, { withFileTypes: true })
  const parent = dirname(directory)
  return {
    path: directory,
    parent: directory === parent ? null : parent,
    folders: entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ name }) => ({ name, path: join(directory, name) })),
  }
}
