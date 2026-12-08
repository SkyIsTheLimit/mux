import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AttachmentsButton, PromptComposer, SendButton } from './index'

it('renders a usable textarea without any built-in controls', () => {
  render(<PromptComposer />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Prompt',
  })
  fireEvent.change(input, { target: { value: 'Draft' } })
  expect(input.value).toBe('Draft')
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true)
  expect(screen.queryByRole('button')).toBeNull()
})

it('composes optional controls and shares one submission path', () => {
  const onSend = vi.fn()
  const onAttachments = vi.fn()
  render(
    <PromptComposer onSend={onSend}>
      <div>
        <AttachmentsButton onClick={onAttachments} />
        <SendButton />
      </div>
    </PromptComposer>,
  )
  const input = screen.getByRole<HTMLTextAreaElement>('textbox')
  const send = screen.getByRole<HTMLButtonElement>('button', { name: 'Send' })
  expect(send.disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Attachments' }))
  expect(onAttachments).toHaveBeenCalledOnce()
  expect(onSend).not.toHaveBeenCalled()

  fireEvent.change(input, { target: { value: '  Compose this  ' } })
  expect(send.disabled).toBe(false)
  expect(fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })).toBe(true)
  expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(
    true,
  )
  expect(onSend).not.toHaveBeenCalled()
  fireEvent.click(send)
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false)
  expect(onSend.mock.calls).toEqual([
    ['Compose this', []],
    ['Compose this', []],
  ])
})

it('previews pasted images and submits only those that were not removed', async () => {
  const onSend = vi.fn()
  render(<PromptComposer onSend={onSend} />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox')
  const draft = '  Describe this image  '
  fireEvent.change(input, { target: { value: draft } })

  expect(
    fireEvent.paste(input, {
      clipboardData: {
        files: [
          new File(['first'], 'first.png', { type: 'image/png' }),
          new File(['second'], 'second.png', { type: 'image/png' }),
        ],
        getData: () => '',
      },
    }),
  ).toBe(false)

  const previews = await Promise.all([
    screen.findByRole<HTMLImageElement>('img', { name: 'Pasted image 1' }),
    screen.findByRole<HTMLImageElement>('img', { name: 'Pasted image 2' }),
  ])
  for (const preview of previews) {
    expect(preview.width).toBe(50)
    expect(preview.height).toBe(50)
    expect(preview.compareDocumentPosition(input)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  }

  const remove = screen.getByRole('button', { name: 'Remove pasted image 1' })
  remove.focus()
  fireEvent.click(remove)
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe(draft)
  expect(screen.getAllByRole('img')).toEqual([previews[1]])
  expect(onSend).not.toHaveBeenCalled()

  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSend).toHaveBeenCalledExactlyOnceWith('Describe this image', [
    { mimeType: 'image/png', base64: 'c2Vjb25k' },
  ])
  await waitFor(() => expect(screen.queryByRole('img')).toBeNull())
})

it('keeps default text pasting for text-only and mixed clipboard data', async () => {
  render(<PromptComposer />)
  const input = screen.getByRole('textbox')
  const getData = (format: string) => (format === 'text/plain' ? 'Text' : '')

  expect(fireEvent.paste(input, { clipboardData: { getData } })).toBe(true)
  expect(screen.queryByRole('img')).toBeNull()

  const file = new File(['image'], 'clipboard.png', { type: 'image/png' })
  expect(
    fireEvent.paste(input, {
      clipboardData: {
        getData,
        // Some browsers expose the image through items rather than files.
        items: [
          { kind: 'string', type: 'text/plain' },
          { kind: 'file', type: file.type, getAsFile: () => file },
        ],
      },
    }),
  ).toBe(true)
  expect(
    await screen.findByRole('img', { name: 'Pasted image 1' }),
  ).toBeTruthy()
})

it('blocks submission while sending without locking the textarea', () => {
  const onSend = vi.fn()
  render(
    <PromptComposer text="Waiting" sending onSend={onSend}>
      <SendButton />
    </PromptComposer>,
  )
  const input = screen.getByRole<HTMLTextAreaElement>('textbox')
  const send = screen.getByRole<HTMLButtonElement>('button', { name: 'Send' })
  expect(input.disabled).toBe(false)
  expect(send.disabled).toBe(true)
  expect(screen.getByRole('status', { name: 'Sending' })).toBeTruthy()
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSend).not.toHaveBeenCalled()
})
