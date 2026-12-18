import { useRef, useState } from 'react'
import type { Ref } from 'react'
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FolderIcon,
  FolderPlusIcon,
} from 'lucide-react'
import type { Machine } from '@mux/protocol'
import { Alert, AlertDescription } from '@mux/ui/alert'
import { Button } from '@mux/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@mux/ui/empty'
import { AddProject } from './add-project'

type ProjectSelectorProps = {
  connection?: Pick<Machine, 'projects' | 'projectId'>
  backButtonRef?: Ref<HTMLButtonElement>
  onClose: () => void
  onSelect: (id: string) => Promise<void>
}

export function ProjectBrowser({
  connection,
  backButtonRef,
  onClose,
  onSelect,
}: ProjectSelectorProps) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const projects = connection?.projects ?? []

  async function select(id: string) {
    setPending(true)
    setError('')
    try {
      await onSelect(id)
      onClose()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not select project.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <section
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
              aria-label="Back to workspace"
              disabled={pending}
              onClick={onClose}
            >
              <ArrowLeftIcon />
            </Button>
            <h1 id="projects-heading" className="text-xl font-semibold">
              Projects
            </h1>
          </div>
          <Button
            ref={trigger}
            size="lg"
            disabled={pending}
            onClick={() => {
              setError('')
              setAdding(true)
            }}
          >
            <FolderPlusIcon data-icon="inline-start" />
            Add Project
          </Button>
        </div>
        {adding && (
          <AddProject finalFocus={trigger} onClose={() => setAdding(false)} />
        )}
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {projects.length ? (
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
                  disabled={pending}
                  onClick={() => void select(project.id)}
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
