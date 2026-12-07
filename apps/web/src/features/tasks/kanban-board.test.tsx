import { fireEvent, render, screen, within } from '@testing-library/react'
import type { Task } from '@mux/protocol'
import { describe, expect, it, vi } from 'vitest'
import { KanbanBoard } from '@mux/core/tasks/components'

const project = {
  id: 'project',
  name: 'Full project name',
  machine: 'Satellite',
  path: '/repos/main',
  worktrees: [
    { id: 'main', localPath: '/repos/main' },
    { id: 'feature', localPath: '/worktrees/feature-long/' },
  ],
}

const task: Task = {
  id: 'task',
  title: 'A task with a long title',
  content: 'A task with a long description',
  projectId: project.id,
  projectName: project.name,
  worktreeId: 'feature',
  status: 'todo',
  satelliteOnline: true,
}

function renderBoard(tasks: Task[]) {
  const onOpen = vi.fn()
  const onBuild = vi.fn(async () => true)
  render(
    <KanbanBoard
      tasks={tasks}
      projects={[project]}
      busy={false}
      onOpen={onOpen}
      onBuild={onBuild}
    />,
  )
  return { onOpen, onBuild }
}

describe('KanbanBoard cards', () => {
  it('renders three content rows and shortens only the worktree name', () => {
    const updatedAt = Date.now() - 3_600_000
    renderBoard([{ ...task, updatedAt }])

    const title = screen.getByText(task.title!)
    const description = screen.getByText(task.content)
    const time = screen.getByText('1 hour ago')
    const label = screen.getByText(`${project.name} · featur`)
    const timestamp = time.parentElement!
    const metadata = timestamp.parentElement!

    expect(Array.from(title.parentElement!.children).slice(0, 3)).toEqual([
      title,
      description,
      metadata,
    ])
    const play = screen.getByRole('button', { name: 'Build' })
    expect(Array.from(metadata.children)).toEqual([
      timestamp,
      label,
      play.parentElement,
    ])
    expect(time.previousElementSibling?.matches('svg.text-label')).toBe(true)
    expect(title.classList.contains('truncate')).toBe(true)
    expect(description.classList.contains('truncate')).toBe(true)
    expect(label.classList.contains('truncate')).toBe(false)
    expect(time.getAttribute('datetime')).toBe(
      new Date(updatedAt).toISOString(),
    )
  })

  it('keeps short worktree names and omits the separator for a missing worktree', () => {
    renderBoard([
      { ...task, worktreeId: 'main' },
      { ...task, id: 'other', worktreeId: undefined },
    ])

    expect(screen.getByText(`${project.name} · main`)).toBeDefined()
    expect(screen.getByText(project.name)).toBeDefined()
  })

  it('shows queued cards in the In progress column with an ellipsis', () => {
    renderBoard([
      task,
      { ...task, id: 'queued', status: 'queued' },
      { ...task, id: 'completed', status: 'completed' },
    ])

    const backlog = within(screen.getByRole('region', { name: 'To do' }))
    expect(backlog.getByRole('button', { name: 'Build' })).toBeDefined()
    expect(backlog.queryByText('Backlog')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Queued' })).toBeNull()
    const inProgress = within(
      screen.getByRole('region', { name: 'In progress' }),
    )
    const queuedCard = inProgress.getByRole('listitem')
    const queued = within(queuedCard)
    const columnIcon = inProgress.getByRole('heading').querySelector('svg')
    const iconName = Array.from(columnIcon!.classList).find((name) =>
      name.startsWith('lucide-circle-'),
    )
    expect(iconName).toBeDefined()
    expect(
      queuedCard.querySelector(`svg.${iconName}.text-label`),
    ).not.toBeNull()
    expect(queued.getByRole('status', { name: 'Queued' })).toBeDefined()
    expect(queued.queryByText('Queued')).toBeNull()
    const completed = within(screen.getByRole('region', { name: 'Completed' }))
    expect(
      within(completed.getByRole('listitem')).queryByText('Completed'),
    ).toBeNull()
  })

  it('stacks empty statuses with zero counts after populated columns', () => {
    renderBoard([{ ...task, status: 'completed' }])

    const board = within(
      screen.getByRole('region', { name: 'Scrollable task board' }),
    )
    const completed = board.getByRole('region', { name: 'Completed' })
    const empty = board.getByRole('list', { name: 'Empty statuses' })
    expect(completed.nextElementSibling).toBe(empty)
    expect(
      within(completed)
        .getByRole('heading')
        .querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull()
    expect(empty.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(5)
    expect(
      within(empty)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'To do 0',
      'In progress 0',
      'Stopped 0',
      'Failed 0',
      'Interrupted 0',
    ])
    expect(board.queryByRole('region', { name: 'To do' })).toBeNull()
  })

  it('shows only the compact status list when the board has no tasks', () => {
    renderBoard([])

    const board = within(
      screen.getByRole('region', { name: 'Scrollable task board' }),
    )
    expect(board.queryByRole('region')).toBeNull()
    expect(
      within(board.getByRole('list', { name: 'Empty statuses' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(6)
  })

  it('keeps editing and building available from a card', () => {
    const { onOpen, onBuild } = renderBoard([task])

    fireEvent.click(screen.getByRole('button', { name: `Edit ${task.title}` }))
    fireEvent.click(screen.getByRole('button', { name: 'Build' }))

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(task)
    expect(onBuild).toHaveBeenCalledExactlyOnceWith(task.id)
  })
})
