import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { Machine, Task } from '@mux/protocol'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { machineKey, workspaceQuery } from '../queries/workspace-queries'
import { Workspace } from './workspace'

vi.mock('@/features/workspace/server/read-workspace-resource', () => ({
  async readWorkspaceResource({
    data,
    signal,
  }: {
    data: { resource: string; workspaceKey: string }
    signal?: AbortSignal
  }) {
    const response = await fetch('/api/workspace/' + data.resource, {
      method: 'GET',
      headers: { 'X-Mux-Workspace': data.workspaceKey },
      signal,
    })
    return response.json()
  },
}))

const snapshot: Machine = {
  name: 'Mux',
  project: 'Project',
  runs: [],
  chat: { messages: [], tasks: [], pending: false, error: '' },
}

function openWorkspace(
  workspaceKey = 'workspace-a',
  initial: Machine | null = snapshot,
) {
  const client = new QueryClient()
  client.setQueryData(workspaceQuery.queryKey, () => ({
    workspaceKey,
    workspaces: [],
  }))
  if (initial) client.setQueryData(machineKey(workspaceKey), initial)
  return render(
    <QueryClientProvider client={client}>
      <Workspace />
    </QueryClientProvider>,
  )
}

function composer() {
  return screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Message Mux',
  })
}

function typeDraft(value: string) {
  fireEvent.change(composer(), { target: { value } })
}

function sendDraft() {
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
}

function mockChatPost(post: (request: RequestInit) => Promise<Response>) {
  vi.stubGlobal('fetch', (_url: string, request: RequestInit) =>
    request.method === 'POST'
      ? post(request)
      : Promise.resolve(Response.json(snapshot)),
  )
}

function acceptedChatPost() {
  return Response.json({ messageId: 'sent-message' }, { status: 202 })
}

function pendingChatPost() {
  let respond!: (response: Response) => void
  const response = new Promise<Response>((resolve) => {
    respond = resolve
  })
  const post = vi.fn((_request: RequestInit) => response)
  mockChatPost(post)
  return { post, respond }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: true }),
  )
})

afterEach(() => {
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

it('updates Projects when the initial workspace request fails', async () => {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  vi.stubGlobal('fetch', (url: string) =>
    url === '/api/workspace/' ? promise : Promise.resolve(Response.json({})),
  )
  openWorkspace('workspace-a', null)
  fireEvent.click(screen.getByRole('button', { name: 'More options' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('tab', { name: 'Projects' }))
  const projects = within(screen.getByRole('tabpanel', { name: 'Projects' }))
  expect(projects.getByRole('status').textContent).toBe('Loading projects…')
  expect(projects.queryByText('No projects yet.')).toBeNull()
  resolve(Response.json({ error: 'Offline' }, { status: 503 }))
  expect((await projects.findByRole('alert')).textContent).toBe(
    'Unable to load projects.',
  )
  expect(projects.queryByText('No projects yet.')).toBeNull()
})

it.each([true, false])(
  'opens the project browser from Settings and preserves the composer draft (mobile: %s)',
  async (mobile) => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: mobile }),
    )
    openWorkspace()
    typeDraft('Keep this draft')
    fireEvent.click(screen.getByRole('button', { name: 'Attachments' }))
    expect(composer().value).toBe('Keep this draft')
    const menu = screen.getByRole('button', { name: 'More options' })
    fireEvent.click(menu)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Projects' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Project' }))
    const back = await screen.findByRole('button', {
      name: 'Back to workspace',
    })
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(back))
    fireEvent.click(back)
    expect(composer().value).toBe('Keep this draft')
    expect(document.activeElement).toBe(menu)
  },
)

it.each([
  { layout: 'List', queuedGroup: 'In progress' },
  { layout: 'Kanban', queuedGroup: 'In progress' },
])(
  'starts a build without leaving the Tasks $layout view',
  async ({ layout, queuedGroup }) => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: false }),
    )
    const task: Task = {
      id: '3c9558b8-3d3f-4562-b747-003811721235',
      title: 'Build the release',
      content: 'Prepare the release package',
      projectId: '524f08e8-7f72-4a77-a92f-a309d419c404',
      projectName: 'Project',
      status: 'todo',
      satelliteOnline: true,
    }
    let chat = { messages: [], tasks: [task], pending: false, error: '' }
    const buildUrl = '/api/workspace/plugins/core/tools/task_start'
    const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
      if (url === buildUrl && request.method === 'POST') {
        chat = {
          ...chat,
          tasks: [{ ...task, status: 'in_progress', runStatus: 'queued' }],
        }
        return Response.json({}, { status: 201 })
      }
      if (url === '/api/workspace/' && request.method === 'GET') {
        return Response.json({ ...snapshot, chat })
      }
      return new Response(null, { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMachine)
    openWorkspace('workspace-a', { ...snapshot, chat })
    if (layout === 'Kanban') {
      fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    }

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build' }))
    })

    expect(fetchMachine).toHaveBeenCalledWith(
      buildUrl,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ taskId: task.id }) }),
    )
    expect(
      screen.getByRole('tab', { name: 'Tasks' }).getAttribute('aria-selected'),
    ).toBe('true')
    const group = screen.getByRole('region', { name: queuedGroup })
    await within(group).findByRole('button', { name: `Edit ${task.title}` })
    expect(within(group).getByRole('status', { name: 'Queued' })).toBeDefined()
  },
)

it.each(['List', 'Kanban'])(
  'keeps the layout switch and New Task together above the %s and opens the form',
  async (layout) => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: false }),
    )
    openWorkspace()

    if (layout === 'Kanban') {
      fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    }
    const layoutSwitch = screen.getByRole('button', {
      name: layout === 'List' ? 'Board' : 'List',
    })
    const newTask = screen.getByRole('button', { name: 'New Task' })
    const taskContent = screen.getByRole('region', {
      name: layout === 'List' ? 'To do' : 'Scrollable task board',
    })
    expect(newTask.parentElement).toBe(layoutSwitch.parentElement)
    expect(newTask.nextElementSibling).toBe(layoutSwitch)
    expect(newTask.compareDocumentPosition(taskContent)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )

    if (layout === 'List') {
      fireEvent.click(
        within(taskContent).getByRole('button', { name: 'To do' }),
      )
    }
    fireEvent.click(newTask)
    await screen.findByRole('dialog', { name: 'New Task' })
  },
)

it('shows activity in the avatar when the Hub reports a pending chat', async () => {
  const pending = { ...snapshot, chat: { ...snapshot.chat!, pending: true } }
  vi.stubGlobal('fetch', (_url: string, request: RequestInit) =>
    Promise.resolve(
      request.method === 'POST' ? acceptedChatPost() : Response.json(pending),
    ),
  )
  openWorkspace()
  expect(screen.queryByText('Mux is active')).toBeNull()

  typeDraft('Start a chat')
  sendDraft()
  const status = await screen.findByText('Mux is active')
  const header = screen.getByRole('heading', { name: 'Mux' }).closest('header')!
  expect(within(header).getByRole('status')).toBe(status)
})

it('restores unsent text across reloads only in the workspace chat that owns it', () => {
  const draft = '  Plan the release\nwithout deploying yet. '
  const first = openWorkspace()
  typeDraft(draft)
  first.unmount()

  const other = openWorkspace('workspace-b')
  expect(composer().value).toBe('')
  typeDraft('Another workspace’s draft')
  other.unmount()

  openWorkspace()
  expect(composer().value).toBe(draft)
})

it('clears the draft from the composer and storage after the Hub accepts it', async () => {
  const { post, respond } = pendingChatPost()
  const view = openWorkspace()
  typeDraft('  Ready to send  ')
  sendDraft()

  expect(post).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      body: JSON.stringify({ message: 'Ready to send' }),
    }),
  )
  expect(composer().value).toBe('  Ready to send  ')
  expect(screen.queryByText('Mux is active')).not.toBeNull()
  expect(window.localStorage.length).toBe(1)

  respond(acceptedChatPost())
  await waitFor(() => expect(composer().value).toBe(''))
  await waitFor(() => expect(screen.queryByText('Mux is active')).toBeNull())
  expect(window.localStorage.length).toBe(0)
  view.unmount()

  openWorkspace()
  expect(composer().value).toBe('')
})

it('sends a pasted image as a chat attachment even without text', async () => {
  const post = vi.fn(async (_request: RequestInit) => acceptedChatPost())
  mockChatPost(post)
  openWorkspace()

  fireEvent.paste(composer(), {
    clipboardData: {
      files: [new File(['image'], 'clipboard.png', { type: 'image/png' })],
      getData: () => '',
    },
  })
  await screen.findByRole('img', { name: 'Pasted image 1' })
  expect(composer().value).toBe('')
  sendDraft()

  await waitFor(() => expect(post).toHaveBeenCalledOnce())
  expect(JSON.parse(String(post.mock.calls[0][0].body))).toEqual({
    message: '',
    attachments: [{ mimeType: 'image/png', base64: 'aW1hZ2U=' }],
  })
  await waitFor(() =>
    expect(screen.queryByRole('img', { name: 'Pasted image 1' })).toBeNull(),
  )
})

it('restores the draft after a failed send and reload', async () => {
  mockChatPost(async () =>
    Response.json({ error: 'Hub unavailable' }, { status: 503 }),
  )
  const view = openWorkspace()
  typeDraft('Keep this on failure')
  sendDraft()

  await screen.findByText('Hub unavailable')
  await waitFor(() => expect(screen.queryByText('Mux is active')).toBeNull())
  expect(composer().value).toBe('Keep this on failure')
  view.unmount()

  openWorkspace()
  expect(composer().value).toBe('Keep this on failure')
})

it('does not clear newer edits when an earlier send succeeds', async () => {
  const { respond } = pendingChatPost()
  const view = openWorkspace()
  typeDraft('First message')
  sendDraft()
  typeDraft('Next message')

  await act(async () => respond(acceptedChatPost()))
  await waitFor(() => {
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled,
    ).toBe(false)
  })
  expect(composer().value).toBe('Next message')
  view.unmount()

  openWorkspace()
  expect(composer().value).toBe('Next message')
})

it('links a composer to a worktree, remembers it per workspace, and sends unlinked after reset', async () => {
  const projectId = '524f08e8-7f72-4a77-a92f-a309d419c404'
  const worktreeId = 'e25e8c31-9388-47bc-ae02-a743890c8207'
  const initialConnection = {
    ...snapshot,
    projects: [
      {
        id: projectId,
        name: 'Release project',
        machine: 'Sample Workstation',
        path: '/repo/main',
        worktrees: [
          {
            id: '782a0769-490a-45e4-93c7-95340dba7337',
            localPath: '/repo/main',
          },
          { id: worktreeId, localPath: '/repo/release' },
        ],
      },
    ],
  }
  const post = vi.fn((_request: RequestInit) =>
    Promise.resolve(acceptedChatPost()),
  )
  vi.stubGlobal('fetch', (_url: string, request: RequestInit) =>
    request.method === 'POST'
      ? post(request)
      : Promise.resolve(Response.json(initialConnection)),
  )
  const open = (workspaceKey = 'workspace-a') =>
    openWorkspace(workspaceKey, initialConnection)
  const button = () => screen.getByRole('button', { name: 'Link project' })
  const picker = () => screen.queryByRole('group', { name: 'Linked project' })
  const worktree = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Worktree' })

  const first = open()
  expect(picker()).toBeNull()
  fireEvent.click(button())
  expect(button().getAttribute('aria-pressed')).toBe('true')
  fireEvent.change(screen.getByRole('combobox', { name: 'Project' }), {
    target: { value: projectId },
  })
  typeDraft('Prepare the release')
  expect(post).not.toHaveBeenCalled()
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled,
  ).toBe(true)
  fireEvent.change(worktree(), { target: { value: worktreeId } })
  sendDraft()
  await waitFor(() => expect(composer().value).toBe(''))
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({
      body: JSON.stringify({
        message: 'Prepare the release',
        project: { projectId, worktreeId },
      }),
    }),
  )
  first.unmount()

  const other = open('workspace-b')
  expect(picker()).toBeNull()
  other.unmount()

  const again = open()
  expect(worktree().value).toBe(worktreeId)
  fireEvent.click(button())
  expect(picker()).toBeNull()
  again.unmount()

  open()
  expect(picker()).toBeNull()
  fireEvent.click(button())
  expect(worktree().value).toBe(worktreeId)
  fireEvent.click(screen.getByRole('button', { name: 'Unlink project' }))
  expect(button().getAttribute('aria-pressed')).toBe('false')
  expect(picker()).toBeNull()
  expect(window.localStorage.length).toBe(0)
  typeDraft('Just a chat')
  sendDraft()
  await waitFor(() => expect(composer().value).toBe(''))
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({
      body: JSON.stringify({ message: 'Just a chat' }),
    }),
  )
})

it('sends without a bot picker and can still ask a bot about a saved message', async () => {
  const botA = '0c827fab-3e85-4e80-aa79-743b6121e1cb'
  const botB = 'bbc03be9-5591-4634-a740-f4cdc66e2cf6'
  const saved = '75191089-34d9-4380-b96e-5581960caf28'
  const chat = {
    ...snapshot.chat!,
    responders: {
      bots: [
        { id: botA, name: 'Mux', isDefault: true },
        { id: botB, name: 'Review Bot', isDefault: false },
      ],
      defaultBotActorId: botA,
    },
    needsResponderMessageId: saved as string | undefined,
  }
  const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
    if (url.endsWith('/chat/ask')) {
      chat.needsResponderMessageId = undefined
      return Response.json({ messageId: saved }, { status: 202 })
    }
    if (url.endsWith('/chat') && request.method === 'POST')
      return acceptedChatPost()
    return Response.json({ ...snapshot, chat })
  })
  vi.stubGlobal('fetch', fetchMachine)
  openWorkspace('workspace-a', { ...snapshot, chat: { ...chat } })

  expect(screen.queryByRole('button', { name: /Bot reply/ })).toBeNull()
  typeDraft('Review this')
  sendDraft()
  await waitFor(() =>
    expect(fetchMachine).toHaveBeenCalledWith(
      '/api/workspace/chat',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          message: 'Review this',
        }),
      }),
    ),
  )

  fireEvent.click(screen.getByRole('button', { name: 'Ask a bot' }))
  const askMenu = await screen.findByRole('menu')
  fireEvent.click(within(askMenu).getByRole('menuitem', { name: 'Review Bot' }))
  await waitFor(() =>
    expect(fetchMachine).toHaveBeenCalledWith(
      '/api/workspace/chat/ask',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ messageId: saved, botActorId: botB }),
      }),
    ),
  )
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Ask a bot' })).toBeNull(),
  )
})

it.each([true, false])(
  'opens and saves instructions through the avatar (mobile: %s)',
  async (mobile) => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: mobile }),
    )
    let instructions = '# Original'
    let profile = { name: 'Mux', title: '' }
    const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
      if (url.endsWith('/bot/skills')) return Response.json({ skills: [] })
      if (url.endsWith('/bot/profile')) {
        if (request.method === 'PATCH')
          profile = JSON.parse(String(request.body))
        return Response.json(profile)
      }
      if (url.endsWith('/bot/instructions')) {
        if (request.method === 'PATCH') {
          instructions = JSON.parse(String(request.body)).text
          return new Response(null, { status: 204 })
        }
        return Response.json({ text: instructions })
      }
      return Response.json(snapshot)
    })
    vi.stubGlobal('fetch', fetchMachine)
    openWorkspace()
    const avatar = screen.getByRole('button', { name: 'Mux instructions' })

    const open = async () => {
      fireEvent.click(avatar)
      const dialog = await screen.findByRole('dialog', {
        name: 'Bot settings',
      })
      const editor = within(dialog).getByRole<HTMLTextAreaElement>('textbox', {
        name: 'Markdown instructions',
      })
      await waitFor(() => expect(editor.disabled).toBe(false))
      return { dialog, editor }
    }
    const actual = await open()
    expect(actual.editor.value).toBe('# Original')
    const form = within(actual.dialog)
    const name = await form.findByDisplayValue('Mux')
    const title = form.getByRole('textbox', { name: 'Title' })
    expect(title.tagName).toBe('INPUT')
    const tablist = form.getByRole('tablist')
    expect(tablist.getAttribute('data-variant')).toBe('line')
    expect(
      name.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      title.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      form
        .getByText('Name', { selector: 'label' })
        .classList.contains('font-normal'),
    ).toBe(true)
    fireEvent.change(name, { target: { value: 'Discarded name' } })
    fireEvent.change(actual.editor, { target: { value: 'Do not save' } })
    fireEvent.click(form.getByRole('tab', { name: 'Skills' }))
    expect(form.getByRole('button', { name: 'Save' })).toBeTruthy()
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(instructions).toBe('# Original')
    expect(profile).toEqual({ name: 'Mux', title: '' })

    const second = await open()
    const reopened = within(second.dialog)
    expect(second.editor.value).toBe('# Original')
    fireEvent.change(reopened.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Scout' },
    })
    fireEvent.change(reopened.getByRole('textbox', { name: 'Title' }), {
      target: { value: 'Project assistant' },
    })
    fireEvent.change(second.editor, { target: { value: '# Revised\n' } })
    fireEvent.click(reopened.getByRole('tab', { name: 'Skills' }))
    fireEvent.click(reopened.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(instructions).toBe('# Revised\n'))
    expect(profile).toEqual({ name: 'Scout', title: 'Project assistant' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  },
)

it.each([true, false])(
  'shows and updates skills from the avatar (mobile: %s)',
  async (mobile) => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: mobile }),
    )
    let enabled = false
    const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
      if (url.endsWith('/bot/profile'))
        return Response.json({ name: 'Mux', title: '' })
      if (url.endsWith('/bot/instructions')) return Response.json({ text: '' })
      if (!url.endsWith('/bot/skills')) return Response.json(snapshot)
      if (request.method === 'PATCH') {
        const body = JSON.parse(String(request.body))
        expect(body.id).toBe('shared:review')
        enabled = body.enabled
        return new Response(null, { status: 204 })
      }
      return Response.json({
        skills: [
          {
            id: 'builtin:mux/manage-tasks',
            name: 'manage-tasks',
            source: 'builtin',
            enabled: true,
            description: 'Manage tasks.',
          },
          {
            id: 'shared:review',
            name: 'review',
            source: 'shared',
            enabled,
            description: 'Review carefully.',
          },
        ],
      })
    })
    vi.stubGlobal('fetch', fetchMachine)
    openWorkspace()
    fireEvent.click(screen.getByRole('button', { name: 'Mux instructions' }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Bot settings' }),
    )
    fireEvent.click(dialog.getByRole('tab', { name: 'Skills' }))
    expect(await dialog.findByText('Required')).toBeTruthy()
    expect(dialog.queryByText('Changes apply to the next bot run.')).toBeNull()
    expect(
      dialog
        .getByRole('heading', { name: 'Built-in' })
        .classList.contains('text-muted-foreground/50'),
    ).toBe(true)
    fireEvent.click(
      await dialog.findByRole('button', { name: 'Shared: Enable review' }),
    )
    expect(
      await dialog.findByRole('button', { name: 'Shared: Disable review' }),
    ).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  },
)

it('restores structured mentions after reload and blocks sending if a bot is no longer eligible', async () => {
  const botA = '0c827fab-3e85-4e80-aa79-743b6121e1cb'
  const botB = 'bbc03be9-5591-4634-a740-f4cdc66e2cf6'
  const chat = {
    ...snapshot.chat!,
    responders: {
      bots: [
        { id: botA, name: 'Mux', isDefault: true },
        { id: botB, name: 'Review Bot', isDefault: false },
      ],
    },
  }
  const fetchMachine = vi.fn(async (_url: string, request: RequestInit) =>
    request.method === 'POST'
      ? acceptedChatPost()
      : Response.json({ ...snapshot, chat }),
  )
  vi.stubGlobal('fetch', fetchMachine)
  const draft = openWorkspace('workspace-a', { ...snapshot, chat })

  expect(screen.queryByRole('listbox')).toBeNull()
  typeDraft('  📦 @')
  fireEvent.keyDown(composer(), { key: 'Enter' })
  expect(composer().value).toBe('  📦 @Mux ')
  expect(fetchMachine).not.toHaveBeenCalledWith(
    '/api/workspace/chat',
    expect.anything(),
  )

  typeDraft('  📦 @Mux checklist @Review')
  const picker = screen.getByRole('listbox', { name: 'Mention a bot' })
  expect(within(picker).queryByText('Mux')).toBeNull()
  fireEvent.click(within(picker).getByRole('option', { name: 'Review Bot' }))
  expect(composer().value).toBe('  📦 @Mux checklist @Review Bot ')

  const text = '  📦 @Mux checklist @Review Bot flag risks'
  typeDraft(text)
  draft.unmount()

  const unavailable = openWorkspace('workspace-a', {
    ...snapshot,
    chat: {
      ...chat,
      responders: { bots: chat.responders.bots.slice(0, 1) },
    },
  })
  expect(composer().value).toBe(text)
  expect(
    screen.getByText(
      'Remove or update unavailable bot mentions before sending.',
    ),
  ).toBeTruthy()
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled,
  ).toBe(true)
  unavailable.unmount()

  openWorkspace('workspace-a', { ...snapshot, chat })
  expect(composer().value).toBe(text)
  sendDraft()
  await waitFor(() =>
    expect(fetchMachine).toHaveBeenCalledWith(
      '/api/workspace/chat',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          message: '📦 @Mux checklist @Review Bot flag risks',
          mentions: [
            { startOffset: 3, endOffset: 7, mentionedActorId: botA },
            { startOffset: 18, endOffset: 29, mentionedActorId: botB },
          ],
        }),
      }),
    ),
  )
})

function delayedResponse() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const satellites = [
  { id: crypto.randomUUID(), name: 'Atlas', online: true },
  { id: crypto.randomUUID(), name: 'Birch', online: true },
  { id: crypto.randomUUID(), name: 'Offline', online: false },
]
const [atlas, birch] = satellites
const listing = (name: string) =>
  Response.json({
    path: '/same',
    parent: '/',
    folders: [{ name, path: '/same/' + name }],
  })

async function openPicker(initial: Machine) {
  openWorkspace('workspace-a', initial)
  fireEvent.click(screen.getByRole('button', { name: 'Link project' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Project' }), {
    target: { value: 'add' },
  })
  return within(await screen.findByRole('dialog', { name: 'Add Project' }))
}

function chooseSatellite(picker: ReturnType<typeof within>, id: string) {
  fireEvent.change(picker.getByRole('combobox', { name: 'Satellite' }), {
    target: { value: id },
  })
}

function createChild(picker: ReturnType<typeof within>, name: string) {
  fireEvent.click(picker.getByRole('button', { name: 'New folder' }))
  fireEvent.change(picker.getByRole('textbox', { name: 'Folder name' }), {
    target: { value: name },
  })
  fireEvent.click(picker.getByRole('button', { name: 'Create' }))
}

it('ignores a delayed folder listing after switching Satellites', async () => {
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  const initial = { ...snapshot, machines: satellites }
  const slow = delayedResponse()
  const fetch = vi.fn(async (url: string) => {
    if (url === '/api/workspace/folders?machineId=' + atlas.id)
      return slow.promise
    if (url === '/api/workspace/folders?machineId=' + birch.id)
      return listing('B only')
    return Response.json(initial)
  })
  vi.stubGlobal('fetch', fetch)
  const picker = await openPicker(initial)
  expect(picker.queryByRole('option', { name: /Offline/ })).toBeNull()
  expect(fetch.mock.calls.some(([url]) => url.includes('folders'))).toBe(false)
  expect(
    picker.getByRole<HTMLButtonElement>('button', { name: 'Add project' })
      .disabled,
  ).toBe(true)
  chooseSatellite(picker, atlas.id)
  expect(fetch.mock.calls.some(([url]) => url.includes(atlas.id))).toBe(true)
  chooseSatellite(picker, birch.id)
  await picker.findByText('B only')
  await act(async () => slow.resolve(listing('A only')))
  expect(picker.queryByText('A only')).toBeNull()
  expect(picker.getByText('B only')).toBeTruthy()
})

it('keeps late Create on A isolated, selects a new child on B, and links only after Add', async () => {
  const projectId = crypto.randomUUID()
  const path = '/same/child'
  const trees = satellites.slice(0, 2).map((machine) => ({
    id: crypto.randomUUID(),
    localPath: path,
    machineId: machine.id,
    machine: machine.name,
  }))
  const project = {
    id: projectId,
    name: 'Example',
    path,
    machine: 'Atlas',
    worktrees: trees.slice(0, 1),
  }
  let current: Machine = {
    ...snapshot,
    machines: satellites,
    projects: [project],
  }
  const slow = delayedResponse()
  const posts: unknown[] = []
  const child = () => Response.json({ name: 'child', path }, { status: 201 })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body))
      posts.push([url, body])
      if (url === '/api/workspace/folders')
        return body.machineId === atlas.id ? slow.promise : child()
      current = {
        ...current,
        projectId,
        projects: [{ ...project, worktrees: trees }],
      }
      return new Response(null, { status: 204 })
    }
    if (url.includes('folders?'))
      return listing(url.includes(atlas.id) ? 'Atlas row' : 'Birch row')
    return Response.json(current)
  })
  const picker = await openPicker(current)
  chooseSatellite(picker, atlas.id)
  await picker.findByText('Atlas row')
  createChild(picker, 'child')
  expect(posts).toEqual([
    [
      '/api/workspace/folders',
      { machineId: atlas.id, path: '/same', name: 'child' },
    ],
  ])
  chooseSatellite(picker, birch.id)
  await picker.findByText('Birch row')
  await act(async () => slow.resolve(child()))
  expect(picker.queryByText('child')).toBeNull()
  expect(picker.getByText('/same')).toBeTruthy()
  fireEvent.change(
    picker.getByRole('combobox', { name: 'Link folder to project' }),
    { target: { value: projectId } },
  )
  createChild(picker, 'child')
  const selected = await picker.findByRole('button', {
    name: 'child',
    pressed: true,
  })
  await waitFor(() => expect(document.activeElement).toBe(selected))
  expect(picker.queryByRole('textbox')).toBeNull()
  expect(picker.getByText('Birch row')).toBeTruthy()
  expect(picker.getByText(path)).toBeTruthy()
  expect(posts).toHaveLength(2)
  expect(posts[1]).toEqual([
    '/api/workspace/folders',
    { machineId: birch.id, path: '/same', name: 'child' },
  ])
  fireEvent.click(picker.getByRole('button', { name: 'Add project' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Add Project' })).toBeNull(),
  )
  expect(posts[2]).toEqual([
    '/api/workspace/projects',
    { machineId: birch.id, path, projectId },
  ])
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Worktree' }).value,
  ).toBe(trees[1].id)
})

it('separates selecting from opening and restores the picker trigger on cancel', async () => {
  const initial = { ...snapshot, machines: satellites }
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    if (!url.includes('folders?')) return Response.json(initial)
    calls.push(url)
    return url.includes('path=')
      ? Response.json({ path: '/same/repo', parent: '/same', folders: [] })
      : listing('repo')
  })
  const picker = await openPicker(initial)
  chooseSatellite(picker, atlas.id)
  fireEvent.click(await picker.findByRole('button', { name: 'repo' }))
  expect(picker.getByText('/same/repo')).toBeTruthy()
  expect(calls).toHaveLength(1)
  fireEvent.click(picker.getByRole('button', { name: 'Open repo' }))
  await picker.findByText('No subfolders.')
  expect(document.activeElement).toBe(
    picker.getByRole('list', { name: 'Folders' }),
  )
  expect(
    picker.getByRole('button', { name: 'same (parent folder)' }),
  ).toBeTruthy()
  expect(calls[1]).toBe(
    '/api/workspace/folders?machineId=' + atlas.id + '&path=%2Fsame%2Frepo',
  )
  fireEvent.click(picker.getByRole('button', { name: 'New folder' }))
  fireEvent.change(picker.getByRole('textbox', { name: 'Folder name' }), {
    target: { value: '.hidden' },
  })
  fireEvent.click(picker.getByRole('button', { name: 'Create' }))
  expect(picker.getByRole('alert').textContent).toMatch(/valid folder name/)
  expect(calls).toHaveLength(2)
  fireEvent.click(picker.getByRole('button', { name: 'Cancel new folder' }))
  expect(picker.getByText('No subfolders.')).toBeTruthy()
  fireEvent.click(picker.getByRole('button', { name: 'Close' }))
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Project' }),
    ),
  )
})

it('merges late creates after returning to Atlas without changing the newer selection', async () => {
  const initial = { ...snapshot, machines: satellites }
  const first = delayedResponse()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      const { name } = JSON.parse(String(init.body))
      if (name === 'first') return first.promise
      return Response.json({ name, path: '/same/' + name })
    }
    if (url.includes('folders?'))
      return listing(url.includes(atlas.id) ? 'A' : 'B')
    return Response.json(initial)
  })
  const picker = await openPicker(initial)
  chooseSatellite(picker, atlas.id)
  await picker.findByText('A')
  createChild(picker, 'first')
  chooseSatellite(picker, birch.id)
  await picker.findByText('B')
  chooseSatellite(picker, atlas.id)
  await picker.findByText('A')
  createChild(picker, 'second')
  await picker.findByRole('button', { name: 'second', pressed: true })
  await act(async () =>
    first.resolve(Response.json({ name: 'first', path: '/same/first' })),
  )
  await picker.findByRole('button', { name: 'first', pressed: false })
  expect(
    picker.getByRole('button', { name: 'second', pressed: true }),
  ).toBeTruthy()
  expect(picker.getByText('/same/second')).toBeTruthy()
})

it('preserves the created child across a resize and links the explicit project sharing its worktree', async () => {
  const media = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => media)
  const path = '/same/repo/app'
  const shared = {
    id: crypto.randomUUID(),
    machineId: atlas.id,
    machine: atlas.name,
    localPath: path,
  }
  const other = {
    id: crypto.randomUUID(),
    machineId: birch.id,
    machine: birch.name,
    localPath: '/other/app',
  }
  const first = {
    id: crypto.randomUUID(),
    name: 'First',
    machine: atlas.name,
    path,
    worktrees: [shared],
  }
  const linked = {
    id: crypto.randomUUID(),
    name: 'Linked',
    machine: birch.name,
    path: other.localPath,
    worktrees: [other],
  }
  let current: Machine = {
    ...snapshot,
    machines: satellites,
    projectId: first.id,
    projects: [first, linked],
  }
  const posts: unknown[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      posts.push(JSON.parse(String(init.body)))
      if (url.endsWith('/folders')) return Response.json({ name: 'app', path })
      current = {
        ...current,
        projects: [first, { ...linked, worktrees: [other, shared] }],
      }
      return new Response(null, { status: 204 })
    }
    if (url.includes('path='))
      return Response.json({ path: '/same/repo', parent: '/same', folders: [] })
    if (url.includes('folders?')) return listing('repo')
    return Response.json(current)
  })
  const picker = await openPicker(current)
  chooseSatellite(picker, atlas.id)
  fireEvent.click(await picker.findByRole('button', { name: 'Open repo' }))
  await picker.findByText('No subfolders.')
  createChild(picker, 'app')
  await picker.findByRole('button', { name: 'app', pressed: true })
  fireEvent.change(
    picker.getByRole('combobox', { name: 'Link folder to project' }),
    { target: { value: linked.id } },
  )
  act(() => {
    media.matches = false
    media.dispatchEvent(new Event('change'))
  })
  const desktop = within(
    await screen.findByRole('dialog', { name: 'Add Project' }),
  )
  expect(
    desktop.getByRole('button', { name: 'app', pressed: true }),
  ).toBeTruthy()
  expect(desktop.getByText(path)).toBeTruthy()
  fireEvent.click(desktop.getByRole('button', { name: 'Add project' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Add Project' })).toBeNull(),
  )
  expect(posts).toEqual([
    { machineId: atlas.id, path: '/same/repo', name: 'app' },
    { machineId: atlas.id, path, projectId: linked.id },
  ])
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Project' }).value,
  ).toBe(linked.id)
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Worktree' }).value,
  ).toBe(shared.id)
  expect(screen.getByRole('option', { name: 'Atlas · app' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'Birch · app' })).toBeTruthy()
})
