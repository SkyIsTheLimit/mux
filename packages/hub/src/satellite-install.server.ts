import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { isInvite, readBearer } from './satellite-pairing.server.ts'

const bootstrap = String.raw`#!/usr/bin/env bash
set -euo pipefail
origin="$1"
code="$2"
case "$(uname -s)" in
  Darwin|Linux) ;;
  *) echo "Mux Satellite supports macOS and Linux." >&2; exit 1 ;;
esac
for dependency in node pnpm curl tar git; do
  command -v "$dependency" >/dev/null || { echo "Install $dependency first." >&2; exit 1; }
done
node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)' || { echo "Node 24 or newer is required." >&2; exit 1; }
[[ "$(pnpm --version)" == 12.* ]] || { echo "pnpm 12 is required." >&2; exit 1; }
base="$HOME/.mux"
if [[ -e "$base/satellite-install" || -e "$base/satellite/pairing.json" ]]; then
  echo "Mux is already installed or paired in $base. Use its existing CLI." >&2
  exit 1
fi
printf 'Install Mux under %s, pair with %s, and start the Satellite? [y/N] ' "$base" "$origin" >/dev/tty
read -r confirm </dev/tty
case "$confirm" in
  y|Y|yes|YES) ;;
  *) exit 0 ;;
esac
umask 077
mkdir -p "$base"
staging="$(mktemp -d "$base/.satellite-install.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
curl -fsS -H "Authorization: Bearer $code" "$origin/api/satellite/install/source.tar.gz" -o "$staging/source.tar.gz"
tar -xzf "$staging/source.tar.gz" -C "$staging"
rm "$staging/source.tar.gz"
(
  cd "$staging"
  pnpm --filter '@mux/cli...' install --prod --frozen-lockfile --store-dir .pnpm-store
)
mkdir "$base/satellite-install"
mv "$staging"/* "$staging"/.pnpm-store "$base/satellite-install/"
printf '%s\n' "Run later: node \"$base/satellite-install/packages/cli/src/index.ts\" satellite status"
printf 'y\n' | MUX_STATE_DIR="$base" node "$base/satellite-install/packages/cli/src/index.ts" install satellite --hub "$origin" --name "$(hostname)" --code "$code"
`

export async function installerResponse(request: Request, file: string) {
  const token = readBearer(request.headers.get('authorization'))
  if (!token || !(await isInvite(token)))
    return new Response(null, { status: 401 })
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  if (file === 'install.sh')
    return new Response(bootstrap, {
      headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' },
    })
  if (file !== 'source.tar.gz') return new Response(null, { status: 404 })

  const cwd = fileURLToPath(new URL('../../../', import.meta.url))
  const files = await satelliteArchiveFiles(cwd)
  const tar = spawn('tar', ['-czf', '-', ...files], {
    cwd,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  tar.on('error', () =>
    tar.stdout.destroy(new Error('Could not package the Satellite.')),
  )
  tar.once('exit', (code) => {
    if (code) tar.stdout.destroy(new Error('Could not package the Satellite.'))
  })
  request.signal.addEventListener('abort', () => tar.kill(), { once: true })
  return new Response(
    Readable.toWeb(tar.stdout) as ReadableStream<Uint8Array>,
    {
      headers: { ...headers, 'Content-Type': 'application/gzip' },
    },
  )
}

async function satelliteArchiveFiles(root: string) {
  const packages = ['cli', 'coding-worker', 'satellite', 'protocol']
  const entries = await Promise.all(
    packages.map((name) =>
      readdir(resolve(root, 'packages', name, 'src'), {
        recursive: true,
        withFileTypes: true,
      }),
    ),
  )
  const sources = entries
    .flat()
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.ts') &&
        !entry.name.endsWith('.test.ts'),
    )
    .map((entry) => relative(root, resolve(entry.parentPath, entry.name)))
    .sort()
  // The Satellite CLI shares the plugin commands, so their local imports must travel too.
  const pluginSources = (await readdir(resolve(root, 'plugins/api/src')))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => `plugins/api/src/${name}`)
  return [
    ...pluginSources,
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'apps/web/package.json',
    'packages/bot-runtime/package.json',
    'packages/hub/package.json',
    'packages/ui/package.json',
    'plugins/api/package.json',
    'plugins/core/package.json',
    ...packages.map((name) => `packages/${name}/package.json`),
    ...sources,
  ]
}
