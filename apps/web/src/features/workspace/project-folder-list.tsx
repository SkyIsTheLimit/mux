import { ArrowUpIcon, ChevronRightIcon, FolderIcon } from 'lucide-react'
import type { FolderListing } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

export function ProjectFolderList({
  listing,
  machineName,
  loading,
  disabled,
  browse,
}: {
  listing: FolderListing
  machineName?: string
  loading: boolean
  disabled: boolean
  browse: (path?: string) => Promise<void>
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2" aria-busy={loading}>
      <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-card px-2 py-1.5">
        <Button
          size="icon-lg"
          variant="ghost"
          aria-label="Parent folder"
          disabled={disabled || !listing.parent}
          onClick={() => void browse(listing.parent ?? undefined)}
        >
          <ArrowUpIcon />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs text-muted-foreground">
            {machineName}
          </div>
          <div className="truncate text-sm" title={listing.path}>
            {listing.path}
          </div>
        </div>
        {loading && (
          <Spinner className="mr-2 shrink-0" aria-label="Opening folder" />
        )}
      </div>
      {listing.folders.length ? (
        <ul aria-label="Folders" className="flex flex-col gap-1">
          {listing.folders.map((folder) => (
            <li key={folder.path}>
              <Button
                variant="ghost"
                className="min-h-11 w-full justify-start"
                disabled={disabled}
                onClick={() => void browse(folder.path)}
              >
                <FolderIcon data-icon="inline-start" />
                <span className="min-w-0 flex-1 truncate text-left">
                  {folder.name}
                </span>
                <ChevronRightIcon data-icon="inline-end" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3 py-4 text-sm text-muted-foreground">
          No subfolders.
        </p>
      )}
    </div>
  )
}
