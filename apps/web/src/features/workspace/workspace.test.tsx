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
import { Workspace } from './workspace'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getRouteApi: () => ({
    useLoaderData: () => ({
      status: 200,
      workspaceKey: 'workspace-a',
      snapshot,
    }),
  }),
}))

const selectWorkspace = vi.hoisted(() => vi.fn())
vi.mock('./workspace-actions', () => ({ selectWorkspace }))

const snapshot: Machine = {
  name: 'Mux',
  project: 'Project',
  runs: [],
  chat: { messages: [], tasks: [], pending: false, error: '' },
}

function openWorkspace(workspaceKey = 'workspace-a') {
  return render(
    <Workspace workspaceKey={workspaceKey} initialConnection={snapshot} />,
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

it('opens and closes the mobile menu from the chat header', async () => {
  openWorkspace()

  const trigger = await screen.findByRole('button', { name: 'Open menu' })
  expect(trigger.closest('[data-chat-edge="top"]')).not.toBeNull()
  fireEvent.click(trigger)

  const drawer = await screen.findByRole('dialog', { name: 'Menu' })
  expect(drawer.getAttribute('data-swipe-direction')).toBe('left')
  const bots = within(within(drawer).getByRole('region', { name: 'Bots' }))
  const addBotRow = bots.getByRole('button', { name: 'Add bot' }).closest('li')!
  expect(
    addBotRow.parentElement?.querySelectorAll('li[aria-hidden="true"]'),
  ).toHaveLength(2)
  expect(addBotRow.nextElementSibling?.getAttribute('aria-hidden')).toBe('true')
  fireEvent.click(within(drawer).getByRole('button', { name: 'Close menu' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
  )
})

it('shows the workspace bot avatars and marks the active chat in the drawer', async () => {
  const mux = { id: crypto.randomUUID(), name: 'Mux', presetKey: 'mux' }
  const other = { id: crypto.randomUUID(), name: 'Notebook', presetKey: null }
  const muxChat = crypto.randomUUID()
  const otherChat = crypto.randomUUID()
  const initialConnection = {
    ...snapshot,
    bots: [mux, other],
    chats: [
      { id: muxChat, title: null, botId: mux.id },
      { id: otherChat, title: null, botId: other.id },
    ],
    chat: { ...snapshot.chat!, id: muxChat },
  }
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={initialConnection}
      workspaces={[{ id: 'workspace-a', name: 'Personal' }]}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
  const drawer = within(await screen.findByRole('dialog', { name: 'Menu' }))
  const bots = within(drawer.getByRole('region', { name: 'Bots' }))
  const muxAvatar = bots.getByRole('button', { name: 'Mux' })
  const addBot = bots.getByRole<HTMLButtonElement>('button', {
    name: 'Add bot',
  })
  const botDivider = muxAvatar.closest('li')?.nextElementSibling
  expect(
    botDivider?.querySelector(
      '[data-slot="separator"][aria-orientation="vertical"]',
    ),
  ).not.toBeNull()
  expect(botDivider?.nextElementSibling).toBe(addBot.closest('li'))
  expect(addBot.disabled).toBe(false)
  expect(muxAvatar.getAttribute('aria-current')).toBe('true')
  expect(
    bots.getByRole('link', { name: 'Notebook' }).getAttribute('href'),
  ).toBe(`/?chat=${otherChat}`)
  expect(bots.queryByText('Mux')).toBeNull()
  const [botsDivider, chatsDivider] = drawer.getAllByRole('separator')
  expect(botsDivider.nextElementSibling).toBe(
    drawer.getByRole('region', { name: 'Bots' }),
  )
  expect(chatsDivider.nextElementSibling).toBe(
    drawer.getByRole('region', { name: 'Chats' }),
  )
  fireEvent.click(muxAvatar)
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
  )
})

it('creates a bot from the drawer and links to its new conversation', async () => {
  const bot = { id: crypto.randomUUID(), name: 'New bot', presetKey: null }
  const chatId = crypto.randomUUID()
  let created = false
  const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
    if (url === '/api/machine/bots' && request.method === 'POST') {
      created = true
      return Response.json(bot, { status: 201 })
    }
    return Response.json({
      ...snapshot,
      bots: created ? [bot] : [],
      chats: created ? [{ id: chatId, title: null, botId: bot.id }] : [],
    })
  })
  vi.stubGlobal('fetch', fetchMachine)
  openWorkspace()

  fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
  const drawer = await screen.findByRole('dialog', { name: 'Menu' })
  await waitFor(() => expect(document.activeElement).toBe(drawer))
  fireEvent.click(within(drawer).getByRole('button', { name: 'Add bot' }))
  const bots = within(within(drawer).getByRole('region', { name: 'Bots' }))
  const avatar = await bots.findByRole('link', { name: bot.name })
  expect(avatar.getAttribute('href')).toBe(`/?chat=${chatId}`)
  expect(
    fetchMachine.mock.calls.filter(
      ([url, request]) =>
        url === '/api/machine/bots' && request.method === 'POST',
    ),
  ).toHaveLength(1)
})

it('lists the workspace chats and returns to the current conversation', async () => {
  const id = crypto.randomUUID()
  const initialConnection = {
    ...snapshot,
    chats: [
      { id, title: 'Workspace Chat' },
      { id: crypto.randomUUID(), title: null },
    ],
    chat: { ...snapshot.chat!, id },
  }
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={initialConnection}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
  const drawer = within(await screen.findByRole('dialog', { name: 'Menu' }))
  const chats = within(drawer.getByRole('region', { name: 'Chats' }))
  const current = chats.getByRole('button', { name: 'Workspace Chat' })
  expect(current.getAttribute('aria-current')).toBe('true')
  expect(chats.getByText('Untitled chat')).toBeTruthy()
  fireEvent.click(current)
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
  )
})

it.each([
  [true, 'Mux and Scout are typing'],
  [false, null],
])(
  'shows named typing indicators only in chats without a bot avatar (%s)',
  async (shared, expected) => {
    const id = crypto.randomUUID()
    const mux = { id: crypto.randomUUID(), name: 'Mux', isDefault: true }
    const scout = { id: crypto.randomUUID(), name: 'Scout', isDefault: false }
    const idle = { id: crypto.randomUUID(), name: 'Idle bot', isDefault: false }
    const initialConnection = {
      ...snapshot,
      bots: [{ ...mux, presetKey: 'mux' }],
      chats: [
        {
          id,
          title: shared ? 'Workspace Chat' : null,
          botId: shared ? null : mux.id,
        },
      ],
      chat: {
        ...snapshot.chat!,
        id,
        pending: true,
        typingBotIds: [mux.id, scout.id],
        responders: { bots: [mux, scout, idle] },
      },
    }
    render(
      <Workspace
        workspaceKey="workspace-a"
        initialConnection={initialConnection}
      />,
    )

    const log = screen.getByRole('log')
    if (expected) {
      expect(within(log).getByRole('status').textContent).toBe(expected)
      expect(within(log).queryByText(/Idle bot/)).toBeNull()
    } else {
      expect(within(log).queryByRole('status')).toBeNull()
    }
  },
)

it('links one-on-one chats by ID and keeps the workspace chat selected by its ID', async () => {
  const workspaceChatId = crypto.randomUUID()
  const muxChatId = crypto.randomUUID()
  const customChatId = crypto.randomUUID()
  const mux = { id: crypto.randomUUID(), name: 'Mux', presetKey: 'mux' }
  const custom = { id: crypto.randomUUID(), name: 'Notebook', presetKey: null }
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{
        ...snapshot,
        workspaceChatId,
        bots: [mux, custom],
        chats: [
          { id: workspaceChatId, title: 'Workspace Chat' },
          { id: muxChatId, title: null, botId: mux.id },
          { id: customChatId, title: null, botId: custom.id },
        ],
        chat: { ...snapshot.chat!, id: workspaceChatId },
      }}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Workspace Chat' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mux instructions' })).toBeNull()
  fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
  const chats = within(screen.getByRole('region', { name: 'Chats' }))
  expect(
    chats
      .getByRole('button', { name: 'Workspace Chat' })
      .getAttribute('aria-current'),
  ).toBe('true')
  expect(chats.getByRole('link', { name: 'Mux' }).getAttribute('href')).toBe(
    `/?chat=${muxChatId}`,
  )
  expect(
    chats.getByRole('link', { name: 'Notebook' }).getAttribute('href'),
  ).toBe(`/?chat=${customChatId}`)
})

it('shows Untitled for a non-bot chat without a title', () => {
  const id = crypto.randomUUID()
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{
        ...snapshot,
        chats: [{ id, title: null, botId: null }],
        chat: { ...snapshot.chat!, id },
      }}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Untitled' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mux instructions' })).toBeNull()
})

it('filters workspaces in the mobile drawer and switches to the selected workspace', async () => {
  selectWorkspace.mockRejectedValueOnce(new Error('Unavailable'))
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={snapshot}
      workspaces={[
        { id: 'workspace-a', name: 'Personal' },
        { id: 'workspace-b', name: 'Studio' },
      ]}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }))

  const drawer = screen.getByRole('dialog', { name: 'Menu' })
  await waitFor(() => expect(document.activeElement).toBe(drawer))
  const picker = screen.getByRole<HTMLInputElement>('combobox', {
    name: 'Workspace',
  })
  expect(picker.value).toBe('Personal')
  act(() => picker.focus())
  fireEvent.keyDown(picker, { key: 'ArrowDown' })
  await screen.findByRole('option', { name: 'Studio' })
  fireEvent.change(picker, { target: { value: 'Stu' } })
  const studio = await screen.findByRole('option', { name: 'Studio' })
  expect(screen.queryByRole('option', { name: 'Personal' })).toBeNull()
  fireEvent.click(studio)
  expect(selectWorkspace).toHaveBeenCalledExactlyOnceWith({
    data: { action: 'switch', id: 'workspace-b' },
  })
  expect(await screen.findByText('Could not open that workspace.')).toBeTruthy()
  expect(picker.disabled).toBe(false)
})

it.each([
  { layout: 'List', queuedGroup: 'In Progress' },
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
    const buildUrl = `/api/machine/tasks/${task.id}/build`
    const fetchMachine = vi.fn(async (url: string, request: RequestInit) => {
      if (url === buildUrl && request.method === 'POST') {
        chat = {
          ...chat,
          tasks: [{ ...task, status: 'in_progress', runStatus: 'queued' }],
        }
        return Response.json({}, { status: 201 })
      }
      if (url === '/api/machine/' && request.method === 'GET') {
        return Response.json({ ...snapshot, chat })
      }
      return new Response(null, { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMachine)
    render(
      <Workspace
        workspaceKey="workspace-a"
        initialConnection={{ ...snapshot, chat }}
      />,
    )
    if (layout === 'Kanban') {
      fireEvent.click(screen.getByRole('button', { name: 'Board' }))
    }

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build' }))
    })

    expect(fetchMachine).toHaveBeenCalledWith(
      buildUrl,
      expect.objectContaining({ method: 'POST' }),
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
      name: layout === 'List' ? 'Backlog' : 'Scrollable task board',
    })
    expect(newTask.parentElement).toBe(layoutSwitch.parentElement)
    expect(newTask.nextElementSibling).toBe(layoutSwitch)
    expect(newTask.compareDocumentPosition(taskContent)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )

    if (layout === 'List') {
      fireEvent.click(
        within(taskContent).getByRole('button', { name: 'Backlog' }),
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
    render(
      <Workspace
        workspaceKey={workspaceKey}
        initialConnection={initialConnection}
      />,
    )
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
  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{ ...snapshot, chat: { ...chat } }}
    />,
  )

  expect(screen.queryByRole('button', { name: /Bot reply/ })).toBeNull()
  typeDraft('Review this')
  sendDraft()
  await waitFor(() =>
    expect(fetchMachine).toHaveBeenCalledWith(
      '/api/machine/chat',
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
      '/api/machine/chat/ask',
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
  const draft = render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{ ...snapshot, chat }}
    />,
  )

  expect(screen.queryByRole('listbox')).toBeNull()
  typeDraft('  📦 @')
  fireEvent.keyDown(composer(), { key: 'Enter' })
  expect(composer().value).toBe('  📦 @Mux ')
  expect(fetchMachine).not.toHaveBeenCalledWith(
    '/api/machine/chat',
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

  const unavailable = render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{
        ...snapshot,
        chat: {
          ...chat,
          responders: { bots: chat.responders.bots.slice(0, 1) },
        },
      }}
    />,
  )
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

  render(
    <Workspace
      workspaceKey="workspace-a"
      initialConnection={{ ...snapshot, chat }}
    />,
  )
  expect(composer().value).toBe(text)
  sendDraft()
  await waitFor(() =>
    expect(fetchMachine).toHaveBeenCalledWith(
      '/api/machine/chat',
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
