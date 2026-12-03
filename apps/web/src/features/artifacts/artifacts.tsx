import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { artifact } from '@mux/protocol'
import { CircleAlertIcon, SearchIcon } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from '@/components/ui/input-group'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { ArtifactPreview } from './artifact-preview'

export function Artifacts() {
  const [search, setSearch] = useState('')
  const request = useWorkspaceRequest()
  const { data, error } = useQuery({
    queryKey: ['artifacts'],
    queryFn: async ({ signal }) =>
      artifact
        .array()
        .parse(await request('artifacts', undefined, 'GET', signal)),
    refetchInterval: 3000,
  })
  const files = data?.filter((file) =>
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
      {!data && error ? (
        <div className="px-4">
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error.message}</AlertTitle>
          </Alert>
        </div>
      ) : !data ? (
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
                    <ArtifactPreview file={file} variant="gallery" />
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
