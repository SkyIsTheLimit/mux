import { useRef, useState } from 'react'
import type { ClipboardEvent, ReactNode } from 'react'
import { XIcon } from 'lucide-react'
import {
  maxPromptImageBytes,
  maxPromptImages,
  promptImageMimeType,
} from '@mux/protocol'
import type { PromptImage } from '@mux/protocol'
import { InputGroup, InputGroupTextarea } from '@mux/ui/input-group'
import { cn } from '@mux/ui/utils'
import { PromptComposerContext } from './composer-context'
import { MentionPicker } from './mention-picker'
import type { MentionOption, PromptMention } from './mentions'
import { useMentions } from '../../hooks/use-mentions'

type PastedImage = {
  id: number
  size: number
  image?: PromptImage
}

function readImage(file: File, mimeType: PromptImage['mimeType']) {
  return new Promise<PromptImage>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = String(reader.result).split(',')[1]
      if (base64) resolve({ mimeType, base64 })
      else reject(new Error('No image data was read.'))
    }
    reader.onerror = reject
    reader.onabort = reject
    reader.readAsDataURL(file)
  })
}

export function PromptComposer({
  children,
  className,
  text,
  onChange,
  placeholder,
  label = placeholder ?? 'Prompt',
  disabled = false,
  sending = false,
  onSend,
  mentionOptions = [],
  draftMentions,
}: {
  children?: ReactNode
  className?: string
  text?: string
  onChange?: (value: string, mentions?: readonly PromptMention[]) => void
  placeholder?: string
  label?: string
  disabled?: boolean
  sending?: boolean
  mentionOptions?: readonly MentionOption[]
  draftMentions?: readonly PromptMention[]
  onSend?: (
    text: string,
    attachments: PromptImage[],
    mentions?: readonly PromptMention[],
  ) => boolean | void | Promise<boolean | void>
}) {
  const [draft, setDraft] = useState('')
  const [attachments, setAttachments] = useState<PastedImage[]>([])
  const [attachmentError, setAttachmentError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const nextId = useRef(0)
  const value = text ?? draft
  const mention = useMentions({
    value,
    options: mentionOptions,
    draftMentions,
    textarea: textareaRef,
    onChange: (next, mentions) => {
      if (text === undefined) setDraft(next)
      if (draftMentions === undefined) onChange?.(next)
      else onChange?.(next, mentions)
    },
  })
  const listOpen = !disabled && mention.matches.length > 0
  const message = value.trim()
  const hasDraft = Boolean(message || attachments.length)
  const canSend = Boolean(
    onSend &&
    hasDraft &&
    !mention.hasUnavailableMentions &&
    attachments.every(({ image }) => image) &&
    !disabled &&
    !sending,
  )

  function pasteImages(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (disabled) return
    // Clipboard implementations may expose files through either collection.
    const clipboard: Partial<DataTransfer> = event.clipboardData
    const files = Array.from(clipboard.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    )
    if (!files.length) {
      for (const item of Array.from(clipboard.items ?? [])) {
        if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
    if (!files.length) return
    // Let the browser insert plain text normally, even on mixed pastes.
    if (!clipboard.getData?.('text/plain')) event.preventDefault()

    let size = attachments.reduce((total, item) => total + item.size, 0)
    const added: PastedImage[] = []
    let error = ''
    for (const file of files) {
      const mimeType = promptImageMimeType.safeParse(file.type)
      if (!mimeType.success || !file.size) {
        error = 'Paste a PNG, JPEG, GIF, or WebP image.'
        continue
      }
      if (
        attachments.length + added.length >= maxPromptImages ||
        size + file.size > maxPromptImageBytes
      ) {
        error = 'Attach up to 8 images totaling 4 MiB.'
        continue
      }
      const id = ++nextId.current
      size += file.size
      added.push({ id, size: file.size })
      void readImage(file, mimeType.data).then(
        (image) => {
          setAttachments((current) =>
            current.map((item) => (item.id === id ? { ...item, image } : item)),
          )
        },
        () => {
          setAttachments((current) => current.filter((item) => item.id !== id))
          setAttachmentError('Could not read the pasted image.')
        },
      )
    }
    setAttachmentError(error)
    setAttachments((current) => [...current, ...added])
  }

  return (
    <PromptComposerContext value={{ canSend, hasDraft, sending }}>
      <form
        className={cn(mentionOptions.length > 0 && 'relative', className)}
        onSubmit={async (event) => {
          event.preventDefault()
          if (!canSend || !onSend) return
          const images = attachments.flatMap(({ image }) =>
            image ? [image] : [],
          )
          const submitted = mention.passedMentions.length
            ? await onSend(message, images, mention.passedMentions)
            : await onSend(message, images)
          if (submitted !== false && images.length) {
            const sent = new Set(attachments.map(({ id }) => id))
            setAttachments((current) =>
              current.filter(({ id }) => !sent.has(id)),
            )
          }
        }}
      >
        {listOpen && (
          <MentionPicker
            id={mention.listId}
            options={mention.matches}
            active={mention.active}
            onSelect={mention.select}
          />
        )}
        {mention.hasUnavailableMentions && (
          <p
            role="status"
            className="pointer-events-auto mb-1 rounded-lg bg-card px-3 py-1 text-sm text-muted-foreground"
          >
            Remove or update unavailable bot mentions before sending.
          </p>
        )}
        <InputGroup
          className={cn(
            'pointer-events-auto rounded-2xl bg-card',
            children && 'pb-9',
          )}
        >
          {(attachments.length > 0 || attachmentError) && (
            <div data-align="block-start" className="w-full px-3 pt-2">
              <div className="flex flex-wrap gap-2">
                {attachments.map(({ id, image }) => (
                  <div key={id} className="relative size-[50px] shrink-0">
                    {image ? (
                      <img
                        src={`data:${image.mimeType};base64,${image.base64}`}
                        alt={`Pasted image ${id}`}
                        width={50}
                        height={50}
                        className="size-full rounded-md object-cover"
                      />
                    ) : (
                      <div className="size-full rounded-md bg-muted" />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove pasted image ${id}`}
                      className="absolute top-0 right-0 flex size-6 cursor-pointer items-center justify-center rounded-full bg-background text-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => {
                        setAttachments((current) =>
                          current.filter((item) => item.id !== id),
                        )
                        setAttachmentError('')
                        textareaRef.current?.focus({ preventScroll: true })
                      }}
                    >
                      <XIcon aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
              {attachmentError && (
                <p role="status" className="text-xs text-muted-foreground">
                  {attachmentError}
                </p>
              )}
            </div>
          )}
          <InputGroupTextarea
            ref={textareaRef}
            aria-label={label}
            aria-autocomplete={mentionOptions.length ? 'list' : undefined}
            aria-controls={listOpen ? mention.listId : undefined}
            aria-activedescendant={
              listOpen ? mention.listId + '-' + mention.active : undefined
            }
            onPaste={pasteImages}
            // Content sizing ignores rows, so reserve two lines plus padding.
            className="min-h-[calc(2lh+--spacing(4))] max-h-32 max-md:text-base pointer-coarse:text-base"
            placeholder={placeholder}
            disabled={disabled}
            value={value}
            maxLength={8000}
            rows={2}
            onChange={(event) => mention.change(event.currentTarget)}
            onSelect={(event) => mention.updateSelection(event.currentTarget)}
            onBlur={mention.close}
            onKeyDown={(event) => {
              if (listOpen && mention.handleKey(event)) return
              if (
                !onSend ||
                event.key !== 'Enter' ||
                event.shiftKey ||
                event.nativeEvent.isComposing
              )
                return
              event.preventDefault()
              if (canSend) event.currentTarget.form?.requestSubmit()
            }}
          />
          {children}
        </InputGroup>
      </form>
    </PromptComposerContext>
  )
}
