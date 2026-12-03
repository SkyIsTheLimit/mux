import { createFileRoute } from '@tanstack/react-router'
import { relayToMachine } from '@/server/machine.server'
import { requireWorkspaceAccount } from '@/server/workspace-auth.server'

export const Route = createFileRoute('/api/machine/$')({
  server: {
    middleware: [requireWorkspaceAccount],
    handlers: {
      GET: ({ request, context }) => relayToMachine(request, context.account),
      POST: ({ request, context }) => relayToMachine(request, context.account),
      PATCH: ({ request, context }) => relayToMachine(request, context.account),
      DELETE: ({ request, context }) =>
        relayToMachine(request, context.account),
    },
  },
})
