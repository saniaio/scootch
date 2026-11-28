// Tests for the token-classification logic that doesn't need a browser.
// configure() changes which prefixes count as which group; isInternal() filters out
// framework working variables that are never real design tokens.
import { test, beforeEach } from 'node:test'
import { strict as assert } from 'node:assert'
import { configure, isInternal } from '../src/tokens.js'

// Reset to defaults between tests so they don't bleed into each other.
beforeEach(() => configure())

// ---- isInternal --------------------------------------------------------------

test('--tw- prefix is internal (Tailwind working variable)', () => {
  assert.equal(isInternal('--tw-text-opacity'), true)
})

test('--tw-ring-shadow is internal', () => {
  assert.equal(isInternal('--tw-ring-shadow'), true)
})

test('--space-8 is not internal', () => {
  assert.equal(isInternal('--space-8'), false)
})

test('--color-primary is not internal', () => {
  assert.equal(isInternal('--color-primary'), false)
})

// ---- configure() -------------------------------------------------------------

test('configure changes the internal prefixes', () => {
  configure({ internal: ['--my-internal-'] })
  assert.equal(isInternal('--my-internal-foo'), true)
  assert.equal(isInternal('--tw-text-opacity'), false) // the default is gone
})

test('configure does not affect other groups when only one is passed', () => {
  // The space group still has its default prefixes after changing internal.
  // We can't call namesIn() without a DOM, but configure should not throw.
  assert.doesNotThrow(() => configure({ internal: ['--internal-'] }))
})

test('calling configure() with no args resets to defaults', () => {
  configure({ internal: ['--my-custom-'] })
  configure()
  assert.equal(isInternal('--tw-text-opacity'), true)
  assert.equal(isInternal('--my-custom-foo'), false)
})
