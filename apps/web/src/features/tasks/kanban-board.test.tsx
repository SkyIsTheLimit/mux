import { fireEvent, render, screen, within } from '@testing-library/react'
import type { Task } from '@mux/protocol'
import { describe, expect, it, vi } from 'vitest'
import { KanbanBoard } from './kanban-board'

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
    const metadata = time.parentElement!

    expect(Array.from(title.parentElement!.children).slice(0, 3)).toEqual([
      title,
      description,
      metadata,
    ])
    expect(Array.from(metadata.children)).toEqual([time, label])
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
    const queued = within(inProgress.getByRole('listitem'))
    expect(queued.getByRole('status', { name: 'Queued' })).toBeDefined()
    expect(queued.queryByText('Queued')).toBeNull()
    const completed = within(screen.getByRole('region', { name: 'Completed' }))
    expect(
      within(completed.getByRole('listitem')).queryByText('Completed'),
    ).toBeNull()
  })

  it('keeps editing and building available from a card', () => {
    const { onOpen, onBuild } = renderBoard([task])

    fireEvent.click(screen.getByRole('button', { name: `Edit ${task.title}` }))
    fireEvent.click(screen.getByRole('button', { name: 'Build' }))

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(task)
    expect(onBuild).toHaveBeenCalledExactlyOnceWith(task.id)
  })
})
