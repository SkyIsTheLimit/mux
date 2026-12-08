import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ChatMarkdown, chatMermaidConfig } from '@mux/core/chats/components'

function renderMarkdown(markdown: string) {
  return render(<ChatMarkdown>{markdown}</ChatMarkdown>)
}

async function waitForDiagram(container: HTMLElement) {
  await waitFor(
    () => {
      expect(
        container.querySelector('[data-streamdown="mermaid"] svg'),
      ).not.toBeNull()
    },
    { timeout: 10_000 },
  )
}

describe('ChatMarkdown Mermaid rendering', () => {
  it('uses strict Mermaid security for chat content', () => {
    expect(chatMermaidConfig.securityLevel).toBe('strict')
  })

  it('renders a valid flowchart as an inline diagram', async () => {
    const { container } = renderMarkdown(`
Before the diagram.

\`\`\`mermaid
flowchart LR
  A[Start] --> B[Finish]
\`\`\`

After the diagram.
`)

    await waitForDiagram(container)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Before the diagram.')).toBeDefined()
    expect(screen.getByText('After the diagram.')).toBeDefined()
  })

  it('renders a C4 context diagram', async () => {
    const { container } = renderMarkdown(`
\`\`\`mermaid
C4Context
  title System Context diagram for Internet Banking System
  Person(customer, "Personal Banking Customer", "A customer of the bank.")
  System(banking, "Internet Banking System", "Allows customers to view accounts.")
  Rel(customer, banking, "Uses")
\`\`\`
`)

    await waitForDiagram(container)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the source and a brief error when a diagram is invalid', async () => {
    const { container } = renderMarkdown(`
Before the diagram.

\`\`\`mermaid
flowchart LR
  A -->
\`\`\`

After the diagram.
`)

    await waitFor(
      () => {
        expect(screen.getByRole('alert')).toBeDefined()
      },
      { timeout: 10_000 },
    )

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Could not render the Mermaid diagram.')
    expect(alert.textContent).toContain('A -->')
    expect(
      container.querySelector('[data-streamdown="mermaid"] svg'),
    ).toBeNull()
    expect(screen.getByText('Before the diagram.')).toBeDefined()
    expect(screen.getByText('After the diagram.')).toBeDefined()
  })

  it('keeps ordinary fenced code blocks on the existing code renderer', async () => {
    const { container } = renderMarkdown(`
Here is ordinary code.

\`\`\`ts
const answer = 42
\`\`\`

Done.
`)

    await waitFor(() => {
      expect(
        container.querySelector('[data-streamdown="code-block"]'),
      ).not.toBeNull()
    })

    expect(
      container
        .querySelector('[data-streamdown="code-block"]')
        ?.getAttribute('data-language'),
    ).toBe('ts')
    await waitFor(() => {
      expect(container.textContent).toContain('const answer = 42')
    })
    expect(container.querySelector('[data-streamdown="mermaid"]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Here is ordinary code.')).toBeDefined()
    expect(screen.getByText('Done.')).toBeDefined()
  })
})
