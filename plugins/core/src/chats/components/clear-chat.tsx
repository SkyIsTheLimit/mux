import { useState } from 'react'
import { CircleAlertIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import { Alert, AlertDescription } from '@mux/ui/alert'
import { Spinner } from '@mux/ui/spinner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@mux/ui/alert-dialog'

export function ClearChat({
  onClear,
  open: controlledOpen,
  onOpenChange,
  trigger,
  description = 'Deletes all messages in this chat.',
}: {
  onClear: () => Promise<void>
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: ReactElement
  description?: string
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const open = controlledOpen ?? internalOpen
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next)
    onOpenChange?.(next)
  }

  async function clear() {
    setPending(true)
    setError('')
    try {
      await onClear()
      setOpen(false)
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not clear the chat.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        setOpen(next)
        if (!next) setError('')
      }}
    >
      {trigger && <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Clear chat?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={() => {
              void clear()
            }}
          >
            {pending ? <Spinner aria-label="Clearing chat" /> : 'Clear chat'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
