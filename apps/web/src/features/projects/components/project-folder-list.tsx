import { useEffect, useRef } from 'react'
import { CheckIcon, ChevronRightIcon, FolderIcon, PlusIcon } from 'lucide-react'
import { Button } from '@mux/ui/button'
import { Input } from '@mux/ui/input'
import { Spinner } from '@mux/ui/spinner'
import type { useFolderBrowser } from '../hooks/use-folder-browser'

export function ProjectFolderList({
  browser,
  saving,
  onAdd,
  onClose,
}: {
  browser: ReturnType<typeof useFolderBrowser>
  saving: boolean
  onAdd: (path: string) => Promise<void>
  onClose: () => void
}) {
  const {
    machineId,
    folders,
    ready,
    target,
    path,
    selected,
    created,
    name,
    creating,
    message,
    editName,
    select,
    create,
    setError,
  } = browser
  const listing = ready ? folders.data : undefined
  const list = useRef<HTMLUListElement>(null)
  const createdRow = useRef<HTMLButtonElement>(null)
  const busy = saving || creating || folders.isFetching
  const disabled = busy || name !== undefined
  const parent =
    listing?.parent?.split(/[\\/]/).filter(Boolean).at(-1) || 'Parent'
  const current =
    listing?.path.split(/[\\/]/).filter(Boolean).at(-1) || listing?.path
  const childName = listing?.folders.find(
    (item) => item.path === selected,
  )?.name

  useEffect(() => {
    if (created) createdRow.current?.focus()
  }, [created])

  function browse(next?: string) {
    list.current?.focus()
    browser.browse(next)
  }

  async function add() {
    if (!target || disabled) return
    setError('')
    try {
      await onAdd(target)
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not add project.',
      )
    }
  }

  return (
    <>
      <div className="flex h-9 shrink-0 items-center gap-2">
        {name === undefined ? (
          <>
            <nav
              aria-label="Folder path"
              className="flex min-w-0 flex-1 items-center"
            >
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0 max-w-1/2 shrink"
                aria-label={parent + ' (parent folder)'}
                disabled={disabled || !listing?.parent}
                onClick={() => browse(listing?.parent ?? undefined)}
              >
                <span className="truncate">{parent}</span>
              </Button>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0 shrink"
                disabled={!ready || disabled}
                aria-pressed={!selected}
                title={listing?.path}
                onClick={() => select()}
              >
                <span className="truncate">{current || 'Home'}</span>
              </Button>
            </nav>
            <Button
              variant="secondary"
              size="lg"
              disabled={!ready || disabled}
              onClick={() => editName('')}
            >
              <PlusIcon data-icon="inline-start" />
              New folder
            </Button>
          </>
        ) : (
          <form
            aria-label="New Folder"
            className="flex w-full items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <Input
              autoFocus
              aria-label="Folder name"
              placeholder="Folder name"
              value={name}
              disabled={busy}
              onChange={(event) => editName(event.target.value)}
            />
            <Button
              type="button"
              aria-label="Cancel new folder"
              variant="ghost"
              disabled={busy}
              onClick={() => editName()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {creating && <Spinner />}Create
            </Button>
          </form>
        )}
      </div>
      <div className="flex h-10 shrink-0 items-center gap-2 overflow-auto text-xs">
        {message ? (
          <>
            <span role="alert" className="text-destructive">
              {message}
            </span>
            {folders.isError && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => (path ? browse() : void folders.refetch())}
              >
                {path ? 'Home folder' : 'Reload folders'}
              </Button>
            )}
          </>
        ) : selected && selected === created && name === undefined ? (
          <div
            role="status"
            className="flex h-full w-full items-center gap-2 rounded-lg border bg-muted px-3"
          >
            <CheckIcon className="size-4 shrink-0" />
            <span className="line-clamp-2 wrap-anywhere">
              Created “{childName}”. It’s selected for this project.
            </span>
          </div>
        ) : null}
      </div>
      <ul
        ref={list}
        tabIndex={-1}
        aria-label="Folders"
        aria-busy={folders.isFetching}
        className="min-h-16 flex-1 divide-y overflow-auto overscroll-contain rounded-lg border bg-background"
      >
        {!machineId && (
          <li className="p-4 text-sm text-muted-foreground">
            Choose a connected Satellite.
          </li>
        )}
        {folders.isFetching && (
          <li className="flex justify-center p-4">
            <Spinner aria-label="Opening folder" />
          </li>
        )}
        {listing && !listing.folders.length && (
          <li className="p-4 text-sm text-muted-foreground">No subfolders.</li>
        )}
        {listing &&
          listing.folders.map((folder) => (
            <li
              key={folder.path}
              data-selected={selected === folder.path}
              className="flex items-center gap-1 px-1 data-[selected=true]:bg-green-600/10"
            >
              <Button
                variant="ghost"
                ref={created === folder.path ? createdRow : undefined}
                aria-pressed={selected === folder.path}
                className="min-h-11 min-w-0 flex-1 justify-start"
                disabled={disabled}
                onClick={() => select(folder.path)}
              >
                <FolderIcon data-icon="inline-start" />
                <span className="truncate">{folder.name}</span>
                {selected === folder.path && (
                  <span
                    aria-hidden="true"
                    className="ml-auto rounded-md border px-1 text-xs text-green-700 dark:text-green-300"
                  >
                    Selected
                  </span>
                )}
              </Button>
              <Button
                size="icon-lg"
                variant="ghost"
                aria-label={'Open ' + folder.name}
                disabled={disabled}
                onClick={() => browse(folder.path)}
              >
                <ChevronRightIcon />
              </Button>
            </li>
          ))}
      </ul>
      <footer className="flex shrink-0 flex-col gap-2 border-t pt-3 md:flex-row md:items-center">
        <div className="min-w-0 flex-1 text-xs">
          <p className="text-muted-foreground">Selected folder</p>
          <p aria-live="polite" className="truncate font-mono" title={target}>
            {target || '—'}
          </p>
        </div>
        <Button
          className="max-md:hidden"
          variant="ghost"
          disabled={saving}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          size="lg"
          disabled={disabled || !ready}
          onClick={() => void add()}
        >
          {saving && <Spinner />}Add project
        </Button>
      </footer>
    </>
  )
}
