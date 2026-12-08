import type { Machine } from '@mux/protocol'
import { machineKey } from '@/features/workspace/queries/workspace-queries'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { buttonVariants } from '@mux/ui/button'
import { cn } from '@mux/ui/utils'
import { AppearanceContext } from '../hooks/appearance-context'
import { WorkspaceSettingsMenu } from './workspace-settings-menu'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('@/features/workspace/hooks/use-workspace-request', () => ({
  useActiveWorkspace: () => ({ workspaceKey: 'workspace-a' }),
  useWorkspaceClient: () => ({ request, workspaceKey: 'workspace-a' }),
}))
vi.mock('@/features/workspace/server/read-workspace-resource', () => ({
  readWorkspaceResource: ({
    data,
    signal,
  }: {
    data: { resource: string }
    signal?: AbortSignal
  }) => request(data.resource, undefined, 'GET', signal),
}))

beforeEach(() => {
  request.mockReset()
  request.mockResolvedValue({ workers: [], unavailable: [] })
})

function openMenu(
  mobile = false,
  satellites?: Machine['machines'],
  projects: Machine['projects'] = [],
) {
  const setAppearance = vi.fn()
  const client = new QueryClient()
  client.setQueryData(machineKey('workspace-a'), {
    projects,
    machines: satellites,
  })
  render(
    <QueryClientProvider client={client}>
      <AppearanceContext
        value={{
          appearance: { theme: 'duality', mode: 'dark' },
          setAppearance,
        }}
      >
        <WorkspaceSettingsMenu
          presentation={mobile ? 'drawer' : 'dialog'}
          onAddProject={vi.fn()}
        />
      </AppearanceContext>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'More options' }))
  return setAppearance
}

it('changes the mode from the Appearance submenu without changing theme', async () => {
  const setAppearance = openMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Appearance' }))
  const light = await screen.findByRole('menuitemradio', { name: 'Light' })
  expect(
    screen.getByRole('menuitemradio', { name: 'Dark', checked: true }),
  ).toBeTruthy()
  expect(screen.getByRole('menuitemradio', { name: 'System' })).toBeTruthy()
  fireEvent.click(light)
  expect(setAppearance).toHaveBeenLastCalledWith({
    theme: 'duality',
    mode: 'light',
  })
})

it('offers all themes in a separate submenu without changing mode', async () => {
  const setAppearance = openMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Theme' }))
  const mono = await screen.findByRole('menuitemradio', { name: 'Mono' })
  expect(
    screen.getAllByRole('menuitemradio').map((item) => item.textContent),
  ).toEqual(['Duality', 'Graphite', 'Mono', 'Sage Garden', 'Dark Matter'])
  fireEvent.click(mono)
  expect(setAppearance).toHaveBeenLastCalledWith({
    theme: 'mono',
    mode: 'dark',
  })
})

it.each([
  { mobile: false, slot: 'dialog-content' },
  { mobile: true, slot: 'drawer-popup' },
])('opens Settings using $slot', async ({ mobile, slot }) => {
  openMenu(mobile)
  fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
  const settings = await screen.findByRole('dialog', { name: 'Settings' })
  expect(settings.getAttribute('data-slot')).toBe(slot)
  if (!mobile) expect(settings.classList.contains('sm:max-w-xl')).toBe(true)
  expect(!!within(settings).queryByRole('button', { name: 'Close' })).toBe(
    !mobile,
  )
  expect(screen.queryByRole('menuitemradio')).toBeNull()
  const tabs = within(settings)
  expect(tabs.getByRole('tablist').getAttribute('data-variant')).toBe('line')
  expect(
    tabs
      .getByRole('heading', { name: 'Settings' })
      .closest('[data-slot$=header]')
      ?.classList.contains('text-left'),
  ).toBe(true)
  expect(tabs.queryByText('Manage your Mux settings.')).toBeNull()
  expect(tabs.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'General',
    'Projects',
    'Satellites',
    'Workers',
  ])
  expect(
    tabs.getByRole('tab', { name: 'General', selected: true }),
  ).toBeTruthy()
  fireEvent.click(tabs.getByRole('tab', { name: 'Projects' }))
  const projects = tabs.getByRole('tabpanel', { name: 'Projects' })
  expect(within(projects).getByText('No projects yet.')).toBeTruthy()
  expect(
    within(projects).getByRole('button', { name: 'Add Project' }),
  ).toBeTruthy()
  fireEvent.click(tabs.getByRole('tab', { name: 'Satellites' }))
  expect(tabs.getByRole('tabpanel', { name: 'Satellites' })).toBeTruthy()
  fireEvent.click(tabs.getByRole('tab', { name: 'Workers' }))
  const workers = tabs.getByRole('tabpanel', { name: 'Workers' })
  const shared = within(workers).getByRole('heading', { name: 'Shared' })
  expect(shared.classList.contains('text-muted-foreground/50')).toBe(true)
  const worker = within(shared.parentElement!).getByRole('listitem')
  expect(within(worker).getByText('Coding Agent Worker')).toBeTruthy()
  expect(
    within(worker).getByText('Works on code in a project folder or worktree.'),
  ).toBeTruthy()
  const custom = within(workers).getByRole('heading', { name: 'Custom' })
  expect(
    await within(custom.parentElement!).findByText('No custom workers yet.'),
  ).toBeTruthy()
  expect(within(workers).queryByText('No shared workers yet.')).toBeNull()
  expect(
    within(workers).getByRole('button', { name: 'New Worker' }),
  ).toBeTruthy()

  fireEvent.click(tabs.getByRole('tab', { name: 'General' }))
  expect(tabs.getByRole('tabpanel', { name: 'General' }).textContent).toBe('')
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(settings)
  if (mobile) {
    const viewport = settings.closest('[data-slot="drawer-viewport"]')!
    fireEvent.pointerDown(viewport, { pointerType: 'touch' })
    fireEvent.pointerUp(viewport, { pointerType: 'touch' })
    fireEvent.click(viewport)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
})

it('lists each workspace project with its Satellite and folder', async () => {
  openMenu(false, undefined, [
    { id: 'alpha', name: 'Alpha', machine: 'Studio', path: '/repo/alpha' },
    { id: 'beta', name: 'Beta', machine: 'Lab', path: '/repo/beta' },
  ])
  fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('tab', { name: 'Projects' }))
  const panel = screen.getByRole('tabpanel', { name: 'Projects' })
  const rows = within(panel).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(within(rows[0]).getByText('Alpha')).toBeTruthy()
  expect(within(rows[0]).getByText('Studio · /repo/alpha')).toBeTruthy()
  expect(within(rows[1]).getByText('Beta')).toBeTruthy()
  expect(within(rows[1]).getByText('Lab · /repo/beta')).toBeTruthy()
})

it.each([
  { mobile: true, size: 'lg', variant: 'outline' },
  { mobile: false, size: 'default', variant: 'ghost' },
] as const)(
  'uses the standard $size $variant trigger',
  ({ mobile, size, variant }) => {
    render(
      <WorkspaceSettingsMenu
        presentation={mobile ? 'drawer' : 'dialog'}
        onAddProject={vi.fn()}
      />,
    )
    const trigger = screen.getByRole('button', { name: 'More options' })
    expect(trigger.className).toBe(cn(buttonVariants({ size, variant })))
  },
)

it.each([true, false])(
  'replaces Settings contents with the worker form (mobile: %s)',
  async (mobile) => {
    openMenu(
      mobile,
      mobile
        ? []
        : [
            { id: 'online', name: 'Local Dev Satellite', online: true },
            { id: 'offline', name: 'Lab Satellite', online: false },
          ],
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
    const settings = await screen.findByRole('dialog', { name: 'Settings' })
    fireEvent.click(within(settings).getByRole('tab', { name: 'Workers' }))
    fireEvent.click(
      within(settings).getByRole('button', { name: 'New Worker' }),
    )
    const editor = screen.getByRole('dialog', { name: 'New Worker' })
    expect(editor).toBe(settings)
    expect(within(editor).queryByRole('tablist')).toBeNull()
    expect(within(editor).getByRole('textbox', { name: 'Name' })).toBe(
      document.activeElement,
    )
    expect(
      within(editor).getByRole('textbox', { name: 'Description' }),
    ).toBeTruthy()
    expect(
      within(editor).getByRole('textbox', { name: 'Instructions' }),
    ).toBeTruthy()
    const satellite = within(editor).getByRole<HTMLSelectElement>('combobox', {
      name: 'Satellite',
    })
    expect(satellite.required).toBe(true)
    expect(satellite.disabled).toBe(mobile)
    expect(
      Array.from(satellite.options, (option) => option.textContent),
    ).toEqual(
      mobile
        ? ['No Satellites paired']
        : [
            'Select a Satellite',
            'Local Dev Satellite',
            'Lab Satellite (offline)',
          ],
    )
    const instructions = within(editor).getByRole('textbox', {
      name: 'Instructions',
    })
    expect(
      instructions.compareDocumentPosition(satellite) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(within(editor).queryByText(/Custom worker publishing/)).toBeNull()
    const create = within(editor).getByRole<HTMLButtonElement>('button', {
      name: 'Create Worker',
    })
    expect(create.disabled).toBe(true)
    expect(satellite.closest('.overflow-y-auto')).not.toBeNull()
    expect(create.closest('.overflow-y-auto')).toBeNull()
    fireEvent.click(
      within(editor).getByRole('button', { name: 'Back to Workers' }),
    )
    const workers = within(settings).getByRole('tabpanel', { name: 'Workers' })
    expect(within(workers).getByRole('button', { name: 'New Worker' })).toBe(
      document.activeElement,
    )
  },
)

it('creates a custom worker on the selected Satellite and lists the saved definition', async () => {
  const machineId = crypto.randomUUID()
  const workers: object[] = []
  request.mockImplementation(
    async (_path: string, body?: Record<string, string>) => {
      if (!body) return { workers, unavailable: [] }
      expect(body).toMatchObject({
        machineId,
        name: 'Research Helper',
        description: 'Collects notes',
        instructions: 'Summarize findings.',
      })
      const entry = {
        id: body.id,
        name: body.name,
        description: body.description,
        satelliteName: 'Studio',
      }
      workers.push(entry)
      return entry
    },
  )
  openMenu(false, [
    { id: machineId, name: 'Studio', online: true },
    { id: crypto.randomUUID(), name: 'Lab', online: false },
  ])
  fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }))
  const settings = await screen.findByRole('dialog', { name: 'Settings' })
  fireEvent.click(within(settings).getByRole('tab', { name: 'Workers' }))
  fireEvent.click(within(settings).getByRole('button', { name: 'New Worker' }))
  const form = within(screen.getByRole('dialog', { name: 'New Worker' }))
  fireEvent.change(form.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'Research Helper' },
  })
  fireEvent.change(form.getByRole('textbox', { name: 'Description' }), {
    target: { value: 'Collects notes' },
  })
  fireEvent.change(form.getByRole('textbox', { name: 'Instructions' }), {
    target: { value: 'Summarize findings.' },
  })
  fireEvent.change(form.getByRole('combobox', { name: 'Satellite' }), {
    target: { value: machineId },
  })
  const create = form.getByRole<HTMLButtonElement>('button', {
    name: 'Create Worker',
  })
  expect(create.disabled).toBe(false)
  fireEvent.click(create)
  const returned = await screen.findByRole('dialog', { name: 'Settings' })
  expect(await within(returned).findByText('Research Helper')).toBeTruthy()
  expect(within(returned).getByText('Studio')).toBeTruthy()
})
