import { useState } from 'react'
import type { Task, TaskEdit } from '@mux/protocol'

export function useTaskDraft({
  task,
  editable = true,
  onClose,
  onSave,
  onDelete,
}: {
  task?: Task
  editable?: boolean
  onClose: () => void
  onSave: (input: TaskEdit) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const [title, setTitle] = useState(task?.title ?? task?.content ?? '')
  const [description, setDescription] = useState(task?.content ?? '')
  const [pending, setPending] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  async function perform(action: 'save' | 'delete') {
    if (action === 'save' && !editable) {
      setError('This task cannot be edited in its current status.')
      return
    }
    setPending(action)
    setError('')
    try {
      if (action === 'save')
        await onSave({ title: title.trim(), description: description.trim() })
      else await onDelete?.()
      onClose()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not update the task.',
      )
    } finally {
      setPending(undefined)
    }
  }

  return {
    title,
    setTitle,
    description,
    setDescription,
    pending,
    editable,
    canDelete: Boolean(onDelete),
    confirmDelete,
    setConfirmDelete,
    error,
    perform,
  }
}
