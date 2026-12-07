import { useState } from 'react'
import type { Artifact } from '@mux/protocol'
import { CircleAlertIcon, SearchIcon } from 'lucide-react'
import { Alert, AlertTitle } from '@mux/ui/alert'
import { Spinner } from '@mux/ui/spinner'
import { Empty, EmptyHeader, EmptyTitle } from '@mux/ui/empty'
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from '@mux/ui/input-group'
import { ArtifactPreview } from './artifact-preview.tsx'

export function Artifacts({
  artifacts,
  error,
  artifactUrl,
}: {
  artifacts?: Artifact[]
  error?: Error | null
  artifactUrl: (file: Artifact) => string
}) {
  const [search, setSearch] = useState('')
  const files = artifacts?.filter((file) =>
    file.filename.toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <section
      aria-label="Artifacts"
      className="flex min-h-0 flex-col gap-4 overflow-y-auto py-4 md:gap-[26px] md:pt-[22px]"
    >
      <div className="px-4">
        <InputGroup className="h-10 md:h-9 md:max-w-88">
          <InputGroupInput
            type="search"
            aria-label="Search artifacts"
            placeholder="Search artifacts"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
      </div>
      {!artifacts && error ? (
        <div className="px-4">
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error.message}</AlertTitle>
          </Alert>
        </div>
      ) : !artifacts ? (
        <div className="flex justify-center p-6">
          <Spinner aria-label="Loading artifacts" />
        </div>
      ) : files?.length ? (
        (['Markdown', 'Images', 'Others'] as const).map((category) => {
          const group = files.filter((file) => file.category === category)
          if (!group.length) return null
          return (
            <section
              key={category}
              aria-label={category}
              className="flex flex-col gap-2.5"
            >
              <h2 className="px-4 text-base font-semibold">{category}</h2>
              <ul className="flex gap-3 overflow-x-auto px-4 py-px">
                {group.map((file) => (
                  <li key={file.id} className="shrink-0">
                    <ArtifactPreview
                      file={file}
                      href={artifactUrl(file)}
                      variant="gallery"
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {search.trim() ? 'No matching artifacts' : 'No artifacts yet'}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </section>
  )
}
