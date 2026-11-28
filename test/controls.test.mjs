// Tests for the controls module's pure logic: kindOf picks the right control kind for each
// value shape, changesOf reports what moved from the defaults, resetControls puts it back.
// No browser or React component needed — these are plain functions.
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { kindOf, changesOf } from '../src/controls.js'

// ---- kindOf ------------------------------------------------------------------

test('boolean is toggle', () => assert.equal(kindOf(true), 'toggle'))
test('false is toggle', () => assert.equal(kindOf(false), 'toggle'))
test('number is number', () => assert.equal(kindOf(42), 'number'))
test('float is number', () => assert.equal(kindOf(0.6), 'number'))
test('zero is number', () => assert.equal(kindOf(0), 'number'))
test('hex colour is colour', () => assert.equal(kindOf('#7c3aed'), 'colour'))
test('short hex is colour', () => assert.equal(kindOf('#fff'), 'colour'))
test('hex with alpha is colour', () => assert.equal(kindOf('#7c3aed88'), 'colour'))
test('rgb() is colour', () => assert.equal(kindOf('rgb(0,0,0)'), 'colour'))
test('rgba() is colour', () => assert.equal(kindOf('rgba(0, 0, 0, 0.5)'), 'colour'))
test('oklch() is colour', () => assert.equal(kindOf('oklch(0.5 0.1 200)'), 'colour'))
test('plain string is text', () => assert.equal(kindOf('Hello'), 'text'))
test('empty string is text', () => assert.equal(kindOf(''), 'text'))
test('options array is choice', () => assert.equal(kindOf({ value: 'a', options: ['a', 'b'] }), 'choice'))
test('nested object without value or options is group', () => assert.equal(kindOf({ x: 0, y: 8 }), 'group'))
test('function is action', () => assert.equal(kindOf(() => {}), 'action'))
test('null is null', () => assert.equal(kindOf(null), null))
test('undefined is null', () => assert.equal(kindOf(undefined), null))
test('{ value: 42 } is number', () => assert.equal(kindOf({ value: 42, min: 0, max: 100 }), 'number'))
test('{ value: true } is toggle', () => assert.equal(kindOf({ value: true }), 'toggle'))
test('{ value: "hi" } is text', () => assert.equal(kindOf({ value: 'hi' }), 'text'))

// ---- changesOf ---------------------------------------------------------------

test('no changes when values match defaults', () => {
  const group = { defaults: { blur: 12, on: true }, values: { blur: 12, on: true } }
  assert.deepEqual(changesOf(group), [])
})

test('reports a changed number', () => {
  const group = { defaults: { blur: 12 }, values: { blur: 24 } }
  const changes = changesOf(group)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].key, 'blur')
  assert.equal(changes[0].from, 12)
  assert.equal(changes[0].to, 24)
})

test('reports a changed boolean', () => {
  const group = { defaults: { on: true }, values: { on: false } }
  const changes = changesOf(group)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].key, 'on')
  assert.equal(changes[0].from, true)
  assert.equal(changes[0].to, false)
})

test('reports a nested change with dot-separated key', () => {
  const group = { defaults: { shadow: { x: 0, y: 8 } }, values: { shadow: { x: 0, y: 16 } } }
  const changes = changesOf(group)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].key, 'shadow.y')
  assert.equal(changes[0].from, 8)
  assert.equal(changes[0].to, 16)
})

test('reports multiple changes', () => {
  const group = { defaults: { blur: 12, spread: 2 }, values: { blur: 24, spread: 4 } }
  assert.equal(changesOf(group).length, 2)
})

test('unchanged sibling is not reported', () => {
  const group = { defaults: { blur: 12, spread: 2 }, values: { blur: 24, spread: 2 } }
  const changes = changesOf(group)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].key, 'blur')
})
