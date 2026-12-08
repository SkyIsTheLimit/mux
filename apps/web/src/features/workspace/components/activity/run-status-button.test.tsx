import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RunStatusButton } from './run-status-button'

it('shows the status popover on mouse hover without a click', async () => {
  render(<RunStatusButton status="running" />)
  const trigger = screen.getByRole('button', { name: 'Run status: Running' })
  fireEvent.pointerEnter(trigger, { pointerType: 'mouse' })
  fireEvent.mouseEnter(trigger)
  fireEvent.mouseMove(trigger)
  expect(await screen.findByRole('dialog', { name: 'Running' })).toBeTruthy()
})
