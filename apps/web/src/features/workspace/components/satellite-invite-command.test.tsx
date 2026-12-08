import { expect, it } from 'vitest'
import { satelliteInviteCommand } from '../satellite-invite-command'

const code = 'a'.repeat(43)

it('uses the saved Hub origin for the download and pairing', () => {
  const command = satelliteInviteCommand(code, 'https://sat.example')
  expect(command).toContain(
    "'https://sat.example'/api/satellite/install/install.sh",
  )
  expect(command).toContain("bash -s -- 'https://sat.example'")
})

it('requires a configured Hub origin and valid invite code', () => {
  expect(satelliteInviteCommand(code, null)).toBe('')
  expect(satelliteInviteCommand('missing', 'https://sat.example')).toBe('')
})
