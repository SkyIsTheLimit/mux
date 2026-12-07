import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EllipsisIcon, PlayIcon, RefreshCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import type { Task } from '@mux/protocol'
import { getTaskDisplayStatus } from './use-task-groups'
import type { TaskViewProps } from './use-task-groups'
import { formatUpdatedAt } from './task-time'

export function TaskItem({
  task,
  projects,
  now,
  busy,
  onOpen,
  onBuild,
  layout = 'kanban',
}: Omit<TaskViewProps, 'tasks'> & {
  task: Task
  now: number
  layout?: 'list' | 'kanban'
}) {
  const title = task.title ?? task.content
  const project = projects.find(({ id }) => id === task.projectId)
  const worktreePath = project?.worktrees?.find(
    ({ id }) => id === task.worktreeId,
  )?.localPath
  const worktreeName =
    worktreePath?.split('/').filter(Boolean).at(-1) ?? worktreePath
  const updatedAt =
    task.updatedAt && task.updatedAt > 0 ? task.updatedAt : undefined
  const hasProject = task.projectName !== ''
  const isKanban = layout === 'kanban'
  const runStatus = task.runStatus ?? task.status
  const { icon: StatusIcon, label: statusLabel } =
    getTaskDisplayStatus(task) ?? {}
  const isToDo = runStatus === 'todo'
  const buildButtonProps = {
    variant: isToDo ? 'ghost' : 'outline',
    size: isToDo ? 'icon-xs' : 'icon',
    className: isKanban && !isToDo ? 'mx-2' : undefined,
  } as const
  const targets =
    project?.worktrees?.filter(({ online }) => online === true) ?? []
  const buildLabel = task.status === 'todo' ? 'Build' : 'Retry'
  const buildIcon = task.status === 'todo' ? <PlayIcon /> : <RefreshCcw />
  const action =
    hasProject &&
    (runStatus === 'queued' ? (
      <span role="status" aria-label="Queued" title="Queued">
        <EllipsisIcon
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />
      </span>
    ) : runStatus === 'running' ? (
      <Spinner aria-label="Pi is working on this task" />
    ) : task.status !== 'completed' && targets.length > 1 ? (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              {...buildButtonProps}
              aria-label={buildLabel}
              disabled={busy}
            >
              {buildIcon}
            </Button>
          }
        />
        <DropdownMenuContent>
          {targets.map(({ id, machine, localPath }) => (
            <DropdownMenuItem
              key={id}
              onClick={() => void onBuild(task.id, id)}
            >
              {machine ? machine + ' · ' : ''}
              {localPath}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : task.status !== 'completed' ? (
      <Button
        {...buildButtonProps}
        aria-label={buildLabel}
        disabled={busy || task.satelliteOnline !== true}
        onClick={() => {
          void onBuild(task.id)
        }}
      >
        {buildIcon}
      </Button>
    ) : null)
  const editButton = (
    <Button
      variant="ghost"
      className={
        isKanban
          ? 'absolute inset-0 h-full w-full rounded-xl'
          : 'absolute inset-0 h-full w-full rounded-none focus-visible:ring-inset'
      }
      aria-label={`Edit ${title}`}
      title={title}
      onClick={() => onOpen(task)}
    />
  )
  const updateTime = updatedAt && (
    <time
      dateTime={new Date(updatedAt).toISOString()}
      className={isKanban ? 'shrink-0' : 'truncate'}
    >
      {formatUpdatedAt(updatedAt, now)}
    </time>
  )

  const statusAndTime = (
    <span className="flex shrink-0 items-center gap-1">
      {StatusIcon && (
        <StatusIcon aria-hidden="true" className="size-3 text-label" />
      )}
      {updateTime}
    </span>
  )
  const metadataAction = (!isKanban || isToDo) && action && (
    <span
      className={`pointer-events-auto inline-flex shrink-0 ${isKanban && !task.projectName ? 'ml-auto' : ''}`}
    >
      {action}
    </span>
  )

  if (!isKanban) {
    return (
      <li className="relative flex w-full min-w-0 items-center gap-0 border-b-0 py-1">
        {editButton}
        <div className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2">
          {StatusIcon && (
            <StatusIcon
              role="img"
              aria-label={statusLabel}
              className="size-3 shrink-0 text-label"
            />
          )}
          <div className="truncate font-heading text-sm leading-snug font-medium text-foreground/75">
            {title}
          </div>
        </div>
        <div className="pointer-events-none relative flex min-w-0 items-center gap-2 text-right text-xs text-muted-foreground">
          {updateTime}
          {hasProject && (
            <span className="truncate text-muted-foreground/75">
              {task.projectName}
              {worktreeName && ` · ${worktreeName}`}
            </span>
          )}
          {metadataAction}
        </div>
      </li>
    )
  }

  const shortWorktreeName = worktreeName
    ? Array.from(worktreeName).slice(0, 6).join('')
    : undefined

  return (
    <li className="min-w-0">
      <Card size="sm" className="relative">
        {editButton}
        <CardHeader className="pointer-events-none">
          <CardTitle className="relative min-w-0 truncate">{title}</CardTitle>
          <CardDescription className="relative min-w-0 truncate">
            {task.content}
          </CardDescription>
          <div className="relative col-span-full flex min-h-4 min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {statusAndTime}
            {task.projectName && (
              <span className="ml-auto min-w-0 wrap-anywhere text-right">
                {task.projectName}
                {shortWorktreeName && ` · ${shortWorktreeName}`}
              </span>
            )}
            {metadataAction}
          </div>
          {!isToDo && action && (
            <CardAction className="pointer-events-auto relative flex flex-col items-end gap-1">
              {action}
            </CardAction>
          )}
        </CardHeader>
      </Card>
    </li>
  )
}
