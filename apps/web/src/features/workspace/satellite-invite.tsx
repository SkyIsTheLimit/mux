import { useEffect, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'

import { satelliteInviteCommand } from './satellite-invite-command'

const inviteRoute = getRouteApi('/invite')

export function SatelliteInvite() {
  const { origin, port } = inviteRoute.useLoaderData()
  const [command, setCommand] = useState('')
  const [copied, setCopied] = useState(false)
  const [needsHttpsEndpoint, setNeedsHttpsEndpoint] = useState(false)
  useEffect(() => {
    const page = new URL(window.location.href)
    setCommand(satelliteInviteCommand(page, origin, port))
    setNeedsHttpsEndpoint(!origin && page.protocol === 'https:')
  }, [origin, port])
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Set up a Mux Satellite</CardTitle>
          <CardDescription>
            Use the terminal on the machine that will run Pi.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm">
            Requires macOS or Linux, Node 24+, pnpm 12, curl, tar, Git, and a
            configured local Pi model. The destination must be able to reach
            this Hub and the dependency registry.
          </p>
          <p className="text-sm">
            The command asks for confirmation, installs Mux under your home
            directory, pairs this machine, and starts a background Satellite.
          </p>
          {command ? (
            <>
              <Textarea
                aria-label="Satellite setup command"
                readOnly
                value={command}
                rows={4}
              />
              <Button
                onClick={() =>
                  void navigator.clipboard
                    .writeText(command)
                    .then(() => setCopied(true))
                    .catch(() => setCopied(false))
                }
              >
                {copied ? 'Copied' : 'Copy setup command'}
              </Button>
            </>
          ) : (
            <p className="text-sm">
              {!origin && !port
                ? 'The Web BFF has no Satellite endpoint configured.'
                : needsHttpsEndpoint
                  ? 'Configure MUX_HUB_PUBLIC_URL with the HTTPS Satellite endpoint.'
                  : 'Open the complete invite link printed by mux satellite invite.'}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
