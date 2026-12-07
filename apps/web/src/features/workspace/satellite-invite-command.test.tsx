import { expect, it } from 'vitest'
import { satelliteInviteCommand } from './satellite-invite-command'

const code = 'a'.repeat(43)

it('uses the LAN hostname from the invite and the direct Hub port', () => {
  const page = new URL(`http://192.0.2.10:3000/invite#${code}`)
  const command = satelliteInviteCommand(page, null, 3001)
  expect(command).toContain(
    "'http://192.0.2.10:3001'/api/satellite/install/install.sh",
  )
  expect(command).not.toContain(':3000')
})

it('requires a configured Satellite URL for an HTTPS invite', () => {
  const page = new URL(`https://mux.example/invite#${code}`)
  expect(satelliteInviteCommand(page, null, 3001)).toBe('')
  expect(satelliteInviteCommand(page, 'https://sat.example', 3001)).toContain(
    "'https://sat.example'/api/satellite/install/install.sh",
  )
})
