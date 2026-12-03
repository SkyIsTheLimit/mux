import { FormFieldLabel } from '@/features/shared/form-field-label'
import type { ReactNode } from 'react'
import { useId } from 'react'
import { CircleAlertIcon } from 'lucide-react'
import type { useTaskDraft } from './use-task-draft'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'

export function TaskForm({
  draft,
  children,
  onClose,
  appearance = 'standard',
}: {
  children?: ReactNode
  draft: ReturnType<typeof useTaskDraft>
  onClose: () => void
  appearance?: 'standard' | 'roomy'
}) {
  const id = useId()
  const {
    title,
    setTitle,
    description,
    setDescription,
    pending,
    editable,
    confirmDelete,
    setConfirmDelete,
    error,
    perform,
  } = draft
  const locked = !editable
  const roomy = appearance === 'roomy'
  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-5 [@media(max-height:640px)]:gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (
          !locked &&
          !pending &&
          !confirmDelete &&
          title.trim() &&
          description.trim()
        )
          void perform('save')
      }}
    >
      <div className="-m-1 flex min-h-0 flex-col gap-5 overflow-y-auto p-1">
        {locked && (
          <Alert>
            <CircleAlertIcon />
            <AlertDescription>
              This task cannot be edited in its current status.
            </AlertDescription>
          </Alert>
        )}
        <FieldGroup
          className={`[@media(max-height:640px)]:gap-2 [@media(max-height:640px)]:[&>[data-slot=field]]:gap-1 ${roomy ? 'gap-[18px]' : ''}`}
        >
          <Field>
            <FormFieldLabel htmlFor={`${id}-title`}>Title</FormFieldLabel>
            <Input
              id={`${id}-title`}
              required
              placeholder={roomy ? 'Enter a task title' : undefined}
              className={roomy ? 'h-11 md:h-9' : undefined}
              maxLength={120}
              value={title}
              disabled={locked || Boolean(pending)}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field>
            <FormFieldLabel htmlFor={`${id}-description`}>
              Description
            </FormFieldLabel>
            <Textarea
              id={`${id}-description`}
              required
              maxLength={8000}
              rows={4}
              placeholder={roomy ? 'Add a description' : undefined}
              className="h-[clamp(4rem,12dvh,6rem)] field-sizing-fixed resize-none overflow-y-auto overscroll-contain"
              value={description}
              disabled={locked || Boolean(pending)}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          {children}
        </FieldGroup>
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {confirmDelete && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Delete this task?</AlertTitle>
            <AlertDescription>
              This also deletes its run history. Chat messages stay.
            </AlertDescription>
          </Alert>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        {confirmDelete ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(pending)}
              onClick={() => setConfirmDelete(false)}
            >
              Keep task
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(pending)}
              onClick={() => {
                void perform('delete')
              }}
            >
              {pending === 'delete' ? (
                <Spinner aria-label="Deleting task" />
              ) : (
                'Delete task'
              )}
            </Button>
          </>
        ) : (
          <>
            {draft.canDelete && (
              <Button
                type="button"
                variant="destructive"
                disabled={Boolean(pending)}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(pending)}
                className={
                  roomy ? 'h-10 min-w-[94px] md:h-9 md:min-w-20' : undefined
                }
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className={
                  roomy ? 'h-10 min-w-[94px] md:h-9 md:min-w-20' : undefined
                }
                disabled={
                  locked ||
                  Boolean(pending) ||
                  !title.trim() ||
                  !description.trim()
                }
              >
                {pending === 'save' ? (
                  <Spinner aria-label="Saving task" />
                ) : (
                  'Save'
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </form>
  )
}
