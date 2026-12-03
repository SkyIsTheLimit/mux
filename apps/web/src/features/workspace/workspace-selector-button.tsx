import { CheckIcon, ChevronUpIcon, PlusIcon, XIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { InputGroupButton } from '@/components/ui/input-group'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ClearChat } from '@/features/chat'
import { authClient } from '@/lib/auth-client'
import { selectWorkspace } from './workspace-actions'

export function WorkspaceSelectorButton({
  active,
  workspaces,
  onClear,
}: {
  active: string
  workspaces: { id: string; name: string }[]
  onClear?: () => Promise<void>
}) {
  const [dialog, setDialog] = useState<'new' | 'clear'>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const formId = useId()
  const activeName =
    workspaces.find(({ id }) => id === active)?.name ?? 'Workspace'

  async function update(data: Parameters<typeof selectWorkspace>[0]['data']) {
    setError('')
    setPending(true)
    try {
      await selectWorkspace({ data })
      window.location.reload()
    } catch {
      setError('Could not open that workspace.')
      setPending(false)
    }
  }

  async function signOut() {
    setError('')
    setPending(true)
    try {
      const { error: failure } = await authClient.signOut()
      if (failure) throw failure
      window.location.replace('/')
    } catch {
      setError('Could not sign out.')
      setPending(false)
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void update({
      action: 'create',
      name: String(form.get('name')),
      description: String(form.get('description')),
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <InputGroupButton
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Switch workspace: ${activeName}`}
            >
              <span className="max-w-28 truncate sm:max-w-40">
                {activeName}
              </span>
              <ChevronUpIcon data-icon="inline-end" />
            </InputGroupButton>
          }
        />
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {workspaces.map(({ id, name }) => (
              <DropdownMenuItem
                key={id}
                disabled={pending}
                onClick={() => void update({ action: 'switch', id })}
              >
                {id === active && <CheckIcon />}
                {name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            onClick={() => {
              setError('')
              setDialog('new')
            }}
          >
            <PlusIcon />
            New Workspace
          </DropdownMenuItem>
          {onClear && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={pending}
                onClick={() => setDialog('clear')}
              >
                <XIcon />
                Clear Chat
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={pending} onClick={() => void signOut()}>
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && dialog !== 'new' && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Dialog
        open={dialog === 'new'}
        onOpenChange={(open) => setDialog(open ? 'new' : undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
          </DialogHeader>
          <form onSubmit={create}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={formId + '-name'}>Name</FieldLabel>
                <Input
                  id={formId + '-name'}
                  name="name"
                  maxLength={120}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={formId + '-description'}>
                  Description
                </FieldLabel>
                <Input
                  id={formId + '-description'}
                  name="description"
                  maxLength={2000}
                />
              </Field>
              {error && <FieldError>{error}</FieldError>}
              <Button type="submit" disabled={pending}>
                Create workspace
              </Button>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
      {onClear && (
        <ClearChat
          onClear={onClear}
          open={dialog === 'clear'}
          onOpenChange={(open) => setDialog(open ? 'clear' : undefined)}
        />
      )}
    </>
  )
}
