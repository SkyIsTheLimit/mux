import { fireEvent, render, screen, within } from '@testing-library/react'
import type { Task } from '@mux/protocol'
import { describe, expect, it, vi } from 'vitest'
import { TaskList } from '@mux/core/tasks/components'

const project = {
  id: 'project',
  name: 'Full project name',
  machine: 'Satellite',
  path: '/repos/main',
  worktrees: [{ id: 'feature', localPath: '/worktrees/feature-long/' }],
}

const task: Task = {
  id: 'task',
  title: 'A long task title',
  content: 'A long task description',
  projectId: project.id,
  projectName: project.name,
  worktreeId: 'feature',
  status: 'todo',
  satelliteOnline: true,
}

function renderList(tasks: Task[], busy = false) {
  const onOpen = vi.fn()
  const onBuild = vi.fn(async () => true)
  render(
    <TaskList
      tasks={tasks}
      projects={[project]}
      busy={busy}
      onOpen={onOpen}
      onBuild={onBuild}
    />,
  )
  return { onOpen, onBuild }
}

describe('TaskList groups', () => {
  it('starts with only Completed collapsed and toggles each group independently', () => {
    renderList([
      task,
      { ...task, id: 'running', title: 'Running', status: 'running' },
      { ...task, id: 'done', title: 'Done', status: 'completed' },
    ])

    expect(screen.queryByRole('button', { name: 'Edit Done' })).toBeNull()

    for (const name of [
      'To do',
      'In progress',
      'Completed',
      'Stopped',
      'Failed',
      'Interrupted',
    ]) {
      const expanded = name !== 'Completed'
      const heading = screen.getByRole('heading', { name })
      const header = within(heading).getByRole<HTMLButtonElement>('button', {
        name,
        expanded,
      })
      const group = screen.getByRole('region', { name })
      const panel = group.querySelector<HTMLElement>(
        '[data-slot="collapsible-content"]',
      )

      expect(panel?.hidden).toBe(!expanded)
      if (expanded) expect(header.getAttribute('aria-controls')).toBe(panel?.id)
      expect(header.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
      expect(header.querySelector('.text-label')).not.toBeNull()
      header.focus()
      expect(document.activeElement).toBe(header)
      fireEvent.click(header)
      expect(header.getAttribute('aria-expanded')).toBe(String(!expanded))
      expect(panel?.hidden).toBe(expanded)
    }

    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Edit Done' })).toBeDefined()

    fireEvent.click(
      screen.getByRole('button', { name: 'To do', expanded: false }),
    )
    expect(
      screen.getByRole('button', { name: `Edit ${task.title}` }),
    ).toBeDefined()
    expect(screen.getByRole('button', { name: 'Edit Done' })).toBeDefined()
  })
})

describe('TaskList rows', () => {
  it('renders a full-width, non-card row with title and inline metadata', () => {
    const updatedAt = Date.now() - 3_600_000
    renderList([{ ...task, updatedAt }])

    const title = screen.getByText('A long task title')
    expect(screen.queryByText(task.content)).toBeNull()
    const time = screen.getByText('1 hour ago')
    const workspace = screen.getByText(`${project.name} · feature-long`)
    const details = title.parentElement!
    const metadata = time.parentElement!
    const play = screen.getByRole('button', { name: 'Build' })
    const row = screen.getByRole('listitem')

    expect(row.querySelector('[data-slot="card"]')).toBeNull()
    expect(row.classList.contains('w-full')).toBe(true)
    expect(details.parentElement).toBe(row)
    expect(row.lastElementChild).toBe(metadata)
    const icon = screen.getByRole('img', { name: 'To do' })
    expect(Array.from(details.children)).toEqual([icon, title])
    expect(title.classList.contains('truncate')).toBe(true)
    expect(Array.from(metadata.children)).toEqual([
      time,
      workspace,
      play.parentElement,
    ])
    expect(icon.classList.contains('text-label')).toBe(true)
    expect(metadata.classList.contains('flex-col')).toBe(false)
    expect(metadata.classList.contains('text-right')).toBe(true)
    expect(time.getAttribute('datetime')).toBe(
      new Date(updatedAt).toISOString(),
    )
  })

  it('shows the project alone when there is no worktree', () => {
    renderList([{ ...task, worktreeId: undefined }])

    expect(screen.getByText(project.name)).toBeDefined()
    expect(screen.queryByText(/ago| · /)).toBeNull()
  })

  it('keeps group order and incoming task order within a group', () => {
    renderList([
      { ...task, id: 'done', title: 'Done', status: 'completed' },
      {
        ...task,
        id: 'stopped',
        title: 'Stopped',
        status: 'stopped',
        updatedAt: 1,
      },
      { ...task, id: 'running', title: 'Running', status: 'running' },
      {
        ...task,
        id: 'failed',
        title: 'Failed',
        status: 'failed',
        updatedAt: 2,
      },
      {
        ...task,
        id: 'second-stopped',
        title: 'Second stopped',
        status: 'stopped',
      },
      task,
    ])

    expect(
      screen.getAllByRole('heading').map((heading) => heading.textContent),
    ).toEqual([
      'To do',
      'In progress',
      'Completed',
      'Stopped',
      'Failed',
      'Interrupted',
    ])
    const stopped = within(screen.getByRole('region', { name: 'Stopped' }))
    expect(
      stopped
        .getAllByRole('button', { name: /^Edit / })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Edit Stopped', 'Edit Second stopped'])
  })

  it('aligns titles and puts controls last for every status', () => {
    const cases: [Task['status'], string, string][] = [
      ['todo', 'To do', 'To do'],
      ['queued', 'In progress', 'Queued'],
      ['running', 'In progress', 'In progress'],
      ['in_progress', 'In progress', 'In progress'],
      ['completed', 'Completed', 'Completed'],
      ['stopped', 'Stopped', 'Stopped'],
      ['failed', 'Failed', 'Failed'],
      ['interrupted', 'Interrupted', 'Interrupted'],
    ]
    renderList(
      cases.map(([status]) => ({
        ...task,
        id: status,
        title: `Task ${status}`,
        status: status === 'queued' ? 'todo' : status,
        runStatus: status === 'queued' ? 'queued' : undefined,
        projectName: status === 'todo' ? '' : task.projectName,
      })),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Completed' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(cases.length)
    for (const [status, group, label] of cases) {
      const section = within(screen.getByRole('region', { name: group }))
      const edit = section.getByRole('button', { name: `Edit Task ${status}` })
      const item = edit.closest('li')!
      const row = within(item)
      const details = row.getByText(`Task ${status}`).parentElement!

      expect(row.queryByText(label)).toBeNull()
      expect(edit.nextElementSibling).toBe(details)
      const metadata = item.lastElementChild!
      if (status === 'completed' || status === 'todo') {
        expect(row.queryByRole('status')).toBeNull()
        continue
      }

      const action = metadata.lastElementChild
      if (status === 'running') {
        const spinner = row.getByRole('status', {
          name: 'Pi is working on this task',
        })
        expect(spinner.parentElement).toBe(action)
      } else if (status === 'queued') {
        expect(row.getByRole('status', { name: 'Queued' }).parentElement).toBe(
          action,
        )
        expect(row.queryByRole('button', { name: 'Build' })).toBeNull()
      } else {
        const retry = row.queryByRole('button', { name: 'Retry' })
        expect(retry?.parentElement).toBe(action)
        expect(row.queryByRole('status')).toBeNull()
      }
    }
  })

  it('keeps edit, build, retry, and running interactions', () => {
    const { onOpen, onBuild } = renderList([
      task,
      { ...task, id: 'running', title: 'Running', status: 'running' },
      { ...task, id: 'failed', title: 'Failed', status: 'failed' },
    ])

    fireEvent.click(screen.getByRole('button', { name: `Edit ${task.title}` }))
    const build = screen.getByRole('button', { name: 'Build' })
    const retry = screen.getByRole('button', { name: 'Retry' })
    expect(build.parentElement?.previousElementSibling?.textContent).toBe(
      `${project.name} · feature-long`,
    )
    expect(retry.parentElement?.previousElementSibling?.textContent).toBe(
      `${project.name} · feature-long`,
    )
    fireEvent.click(build)
    fireEvent.click(retry)

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(task)
    expect(onBuild.mock.calls).toEqual([[task.id], ['failed']])
    expect(screen.getByLabelText('Pi is working on this task')).toBeDefined()
  })

  it('disables build while busy without disabling editing', () => {
    const { onOpen, onBuild } = renderList([task], true)
    const build = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Build',
    })

    expect(build.disabled).toBe(true)
    fireEvent.click(build)
    fireEvent.click(screen.getByRole('button', { name: `Edit ${task.title}` }))
    expect(onBuild).not.toHaveBeenCalled()
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(task)
  })
})

it('disables Play when the assigned Satellite is offline', () => {
  const { onBuild, onOpen } = renderList([{ ...task, satelliteOnline: false }])
  const play = screen.getByRole<HTMLButtonElement>('button', { name: 'Build' })
  expect(play.disabled).toBe(true)
  fireEvent.click(play)
  fireEvent.click(screen.getByRole('button', { name: `Edit ${task.title}` }))
  expect(onBuild).not.toHaveBeenCalled()
  expect(onOpen).toHaveBeenCalledOnce()
})

it('chooses an online linked folder when several run targets are available', async () => {
  const onBuild = vi.fn(async () => true)
  render(
    <TaskList
      tasks={[task]}
      projects={[
        {
          ...project,
          worktrees: [
            {
              id: 'atlas',
              localPath: '/atlas/repo',
              online: true,
              machine: 'Atlas',
            },
            {
              id: 'sample-node',
              localPath: '/sample-node/repo',
              online: true,
              machine: 'Sample Node',
            },
            {
              id: 'offline',
              localPath: '/offline/repo',
              online: false,
              machine: 'Offline',
            },
          ],
        },
      ]}
      busy={false}
      onOpen={vi.fn()}
      onBuild={onBuild}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Build' }))
  const target = await screen.findByRole('menuitem', {
    name: 'Sample Node · /sample-node/repo',
  })
  expect(screen.queryByRole('menuitem', { name: /Offline/ })).toBeNull()
  fireEvent.click(target)
  expect(onBuild).toHaveBeenCalledExactlyOnceWith(task.id, 'sample-node')
})
