// Tests for the notes server's security check (refusal) and basic request routing (handle).
// These are the most important tests: notes are instructions an agent acts on, so only the
// app's own page may read or write them.
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { refusal, createStore, handle } from '../server/store.js'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Build a header() function from a plain object — same signature as what the adapters pass in.
const h = (headers) => (name) => headers[name.toLowerCase()]

// ---- refusal() ----------------------------------------------------------------

test('same-origin request is allowed', () => {
  assert.equal(refusal('GET', h({ 'sec-fetch-site': 'same-origin' })), null)
})

test('cross-site request is blocked', () => {
  assert.ok(refusal('GET', h({ 'sec-fetch-site': 'cross-site' })))
})

test('none (browser navigation, same window) is allowed', () => {
  assert.equal(refusal('GET', h({ 'sec-fetch-site': 'none' })), null)
})

test('no headers at all (curl, a script) is allowed', () => {
  assert.equal(refusal('GET', h({})), null)
})

test('origin matches host is allowed', () => {
  assert.equal(refusal('GET', h({ origin: 'http://localhost:3000', host: 'localhost:3000' })), null)
})

test('origin does not match host is blocked', () => {
  assert.ok(refusal('GET', h({ origin: 'http://evil.example.com', host: 'localhost:3000' })))
})

test('POST without JSON content-type is blocked', () => {
  assert.ok(refusal('POST', h({ 'sec-fetch-site': 'same-origin' })))
})

test('POST with JSON content-type is allowed', () => {
  assert.equal(refusal('POST', h({ 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' })), null)
})

test('POST with application/json; charset=utf-8 is allowed', () => {
  assert.equal(refusal('POST', h({ 'sec-fetch-site': 'same-origin', 'content-type': 'application/json; charset=utf-8' })), null)
})

// ---- handle() ----------------------------------------------------------------
// Use a real store in a temp folder so the full read-write-read path is exercised.

test('GET returns empty list from a fresh store', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'scootch-test-'))
  try {
    const store = createStore({ dir })
    const res = await handle(store, 'GET', 'http://x/', null)
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('POST adds a note and GET returns it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'scootch-test-'))
  try {
    const store = createStore({ dir })
    const note = { id: 'n1', page: '/home', comment: 'Check this' }
    const post = await handle(store, 'POST', 'http://x/', note)
    assert.equal(post.status, 200)
    assert.equal(post.body.id, 'n1')
    assert.equal(post.body.status, 'open')

    const get = await handle(store, 'GET', 'http://x/?page=%2Fhome', null)
    assert.equal(get.body.length, 1)
    assert.equal(get.body[0].comment, 'Check this')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('PATCH updates a note', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'scootch-test-'))
  try {
    const store = createStore({ dir })
    await handle(store, 'POST', 'http://x/', { id: 'n2', page: '/home', comment: 'Before' })
    const patch = await handle(store, 'PATCH', 'http://x/', { id: 'n2', comment: 'After', status: 'resolved' })
    assert.equal(patch.status, 200)
    assert.equal(patch.body.comment, 'After')
    assert.equal(patch.body.status, 'resolved')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('POST without id or page returns 400', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'scootch-test-'))
  try {
    const store = createStore({ dir })
    const res = await handle(store, 'POST', 'http://x/', { comment: 'Missing id and page' })
    assert.equal(res.status, 400)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
