import { useRef, useState } from 'react'
import type { Ref } from 'react'
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FolderIcon,
  FolderPlusIcon,
  MonitorIcon,
} from 'lucide-react'
import type { FolderListing, Machine } from '@mux/protocol'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { ProjectFolderList } from './project-folder-list'

type ProjectSelectorProps = {
  connection?: Pick<Machine, 'projects' | 'machines' | 'projectId'>
  backButtonRef?: Ref<HTMLButtonElement>
  onClose: () => void
  onListFolders: (path?: string, machineId?: string) => Promise<FolderListing>
  onAdd: (path: string, machineId?: string, projectId?: string) => Promise<void>
  onSelect: (id: string) => Promise<void>
}

export function ProjectSelector({
  connection,
  backButtonRef,
  onClose,
  onListFolders,
  onAdd,
  onSelect,
}: ProjectSelectorProps) {
  const [listing, setListing] = useState<FolderListing>()
  const [pending, setPending] = useState<'folder' | 'project'>()
  const [error, setError] = useState('')
  const scrollArea = useRef<HTMLElement>(null)
  const projects = connection?.projects ?? []
  const machines = connection?.machines ?? []
  const [chosenMachine, setChosenMachine] = useState('')
  const [linkedProject, setLinkedProject] = useState('')
  const machine =
    machines.find(({ id }) => id === chosenMachine) ??
    machines.find(({ online }) => online)

  async function execute(
    kind: NonNullable<typeof pending>,
    action: () => Promise<void>,
  ) {
    setPending(kind)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Mux couldn’t complete that request.',
      )
    } finally {
      setPending(undefined)
    }
  }

  function browse(path?: string) {
    return execute('folder', async () => {
      setListing(await onListFolders(path, machine?.id))
      scrollArea.current?.scrollTo(0, 0)
    })
  }

  return (
    <section
      ref={scrollArea}
      aria-labelledby="projects-heading"
      className="min-h-0 flex-1 overflow-auto px-4 py-6 sm:px-6 sm:py-10"
    >
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              ref={backButtonRef}
              size="icon-lg"
              variant="ghost"
              aria-label={listing ? 'Back to projects' : 'Back to workspace'}
              disabled={Boolean(pending)}
              onClick={() => {
                if (!listing) return onClose()
                setListing(undefined)
                setError('')
              }}
            >
              <ArrowLeftIcon />
            </Button>
            <h1 id="projects-heading" className="text-xl font-semibold">
              {listing ? 'Choose a folder' : 'Projects'}
            </h1>
          </div>
          {listing ? (
            <Button
              size="lg"
              disabled={Boolean(pending)}
              onClick={() =>
                void execute('project', async () => {
                  await onAdd(
                    listing.path,
                    machine?.id,
                    linkedProject || undefined,
                  )
                  onClose()
                })
              }
            >
              {pending === 'project' && <Spinner data-icon="inline-start" />}
              Add this folder
            </Button>
          ) : (
            <Button
              size="lg"
              disabled={Boolean(pending) || !machine?.online}
              onClick={() => void browse()}
            >
              {pending === 'folder' ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <FolderPlusIcon data-icon="inline-start" />
              )}
              Add project
            </Button>
          )}
        </div>
        {!listing && machines.length > 0 && (
          <NativeSelect
            aria-label="Satellite"
            value={machine?.id ?? ''}
            onChange={(event) => setChosenMachine(event.target.value)}
          >
            {!machine && (
              <NativeSelectOption value="" disabled>
                Choose a Satellite
              </NativeSelectOption>
            )}
            {machines.map(({ id, name, online }) => (
              <NativeSelectOption key={id} value={id}>
                {name} · {online ? 'Online' : 'Offline'}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {!machine?.online && !listing && (
          <Alert>
            <MonitorIcon />
            <AlertDescription>
              Connect your machine to add a project.
            </AlertDescription>
          </Alert>
        )}
        {listing && projects.length > 0 && (
          <NativeSelect
            aria-label="Link folder to project"
            value={linkedProject}
            disabled={Boolean(pending)}
            onChange={(event) => setLinkedProject(event.target.value)}
          >
            <NativeSelectOption value="">
              Create a new project
            </NativeSelectOption>
            {projects.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                Link to {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {listing ? (
          <ProjectFolderList
            listing={listing}
            machineName={machine?.name}
            loading={pending === 'folder'}
            disabled={Boolean(pending)}
            browse={browse}
          />
        ) : projects.length ? (
          <ul aria-label="Projects" className="flex flex-col gap-1">
            {projects.map((project) => (
              <li key={project.id}>
                <Button
                  variant={
                    connection?.projectId === project.id ? 'secondary' : 'ghost'
                  }
                  className="min-h-14 w-full justify-start gap-3 px-3"
                  aria-current={
                    connection?.projectId === project.id ? 'true' : undefined
                  }
                  disabled={Boolean(pending)}
                  onClick={() =>
                    void execute('project', async () => {
                      await onSelect(project.id)
                      onClose()
                    })
                  }
                >
                  <FolderIcon data-icon="inline-start" />
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                    <span className="w-full truncate text-left">
                      {project.name}
                    </span>
                    <span className="w-full truncate text-left text-xs font-normal text-muted-foreground">
                      {project.machine} · {project.path}
                    </span>
                  </span>
                  {connection?.projectId === project.id ? (
                    <CheckIcon />
                  ) : (
                    <ChevronRightIcon />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderIcon />
              </EmptyMedia>
              <EmptyTitle>No projects yet</EmptyTitle>
              <EmptyDescription>
                Add an existing folder to start a project.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </section>
  )
}
