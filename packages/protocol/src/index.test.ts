import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codingArtifact, control, messageText, parseHubOrigin } from './index.ts'

test('validates messages and control commands', () => {
  assert.equal(messageText.parse('  task  '), 'task')
  assert.equal(messageText.safeParse('  ').success, false)
  assert.equal(control.safeParse({ action: 'stop' }).success, true)
  assert.equal(control.safeParse({ action: 'followUp' }).success, false)
})

test('accepts file contents up to 256 KiB with a single valid filename', () => {
  const input = { filename: 'review 📎.md', base64: Buffer.alloc(256 * 1024).toString('base64') }
  assert.equal(codingArtifact.safeParse(input).success, true)
  assert.equal(codingArtifact.safeParse({...input, base64: Buffer.alloc(256 * 1024 + 1).toString('base64')}).success, false)
  assert.equal(codingArtifact.safeParse({...input, filename: '../file'}).success, false)
  assert.equal(codingArtifact.safeParse({...input, filename: '\ud800'}).success, false)
})

test('accepts LAN and HTTPS Hub addresses without paths', () => {
  assert.equal(parseHubOrigin('http://192.168.1.10:3000'), 'http://192.168.1.10:3000')
  assert.equal(parseHubOrigin('https://hub.example.ts.net'), 'https://hub.example.ts.net')
  assert.throws(() => parseHubOrigin('ftp://hub.example.ts.net'))
  assert.throws(() => parseHubOrigin('http://192.168.1.10:3000/path'))
})
