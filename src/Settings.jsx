'use client'

// Scootch's Settings: a page of the panel, opened from the gear, last of the bar's tools. Each setting is
// remembered in this browser. Scootch keeps their state (useSettings) and passes it here; this file holds
// the page, the wiggle that hides Scootch, and the blocking of the page's hovers.
import { createContext, useEffect, useRef, useState } from 'react'
import { Check as Tick, Copy, Info, Moon, Select, Sun, Tooltip } from './system/index'
import { VERSION } from './version'

// ---- The wiggle: hold ⌘ and shake the mouse left and right to hide Scootch, or bring it back ----

// A shake is a swing left and one back right, so two turns. Each swing is at least SWING px, and all of
// them land within WINDOW ms.
const SWING = 24
const WINDOW = 800

// shakes: how many it takes (2 or 3), or 0 for off
export function useWiggle(shakes, onWiggle) {
  const fire = useRef(onWiggle)
  fire.current = onWiggle
  useEffect(() => {
    if (!shakes) return
    let dir = 0 // the direction of the current swing: -1 left, 1 right
    let run = 0 // how far it has gone that way
    let turns = [] // when it changed direction
    const reset = () => ((dir = 0), (run = 0), (turns = []))
    const onMove = (e) => {
      if (!e.metaKey) return reset()
      const d = Math.sign(e.movementX)
      if (!d) return
      if (d === dir) {
        run += Math.abs(e.movementX)
        return
      }
      // A turn counts once the swing before it was long enough
      if (dir && run >= SWING) {
        const now = performance.now()
        turns = [...turns.filter((t) => now - t < WINDOW), now]
        if (turns.length >= shakes * 2) {
          reset()
          fire.current()
          return
        }
      }
      dir = d
      run = Math.abs(e.movementX)
    }
    const onKeyUp = (e) => e.key === 'Meta' && reset()
    window.addEventListener('mousemove', onMove)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', reset)
    }
  }, [shakes])
}

// ---- Blocking the page's hovers while Scootch is open ----

// The page's :hover rules are made to match only Scootch's own pieces (its panel and its menus), so the
// page holds still under the pointer; they're put back as they were when it stops. Stylesheets added
// later (a hot reload) are caught too. The page's own hover events (mouseover, pointerenter…) are stopped
// before they reach it. Stylesheets from another site can't be read, so their hovers stay.
const OURS = '[data-scootch], [data-scootch] *, .sc-ui-positioner, .sc-ui-positioner *'
const HOVER = /:hover(?![\w-])/g
const HAS_HOVER = /:hover(?![\w-])/
const HOVER_EVENTS = ['mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave']

export function useBlockHovers(on, isOurs) {
  const oursRef = useRef(isOurs)
  oursRef.current = isOurs
  useEffect(() => {
    if (!on) return
    const changed = new Map() // rule → its selector as the page wrote it
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule.selectorText && !changed.has(rule) && HAS_HOVER.test(rule.selectorText)) {
          const was = rule.selectorText
          rule.selectorText = was.replace(HOVER, `:hover:where(${OURS})`)
          changed.set(rule, was)
        }
        if (rule.cssRules) walk(rule.cssRules)
      }
    }
    const run = () => {
      for (const sheet of document.styleSheets) {
        try {
          walk(sheet.cssRules)
        } catch {
          // another site's stylesheet: not readable
        }
      }
    }
    run()
    const mo = new MutationObserver(run)
    mo.observe(document.head, { childList: true, subtree: true, characterData: true })
    const stop = (e) => {
      if (!oursRef.current(e.target)) e.stopPropagation()
    }
    for (const type of HOVER_EVENTS) window.addEventListener(type, stop, true)
    return () => {
      mo.disconnect()
      for (const type of HOVER_EVENTS) window.removeEventListener(type, stop, true)
      for (const [rule, was] of changed) {
        try {
          rule.selectorText = was
        } catch {}
      }
    }
  }, [on])
}

// ---- The settings themselves ----

export const BLOCKS = [
  ['links', 'Links'],
  ['buttons', 'Buttons'],
  ['hovers', 'Hovers'],
]
export const DEFAULT_SETTINGS = {
  theme: 'page', // 'page' follows the page; or 'light' / 'dark' (embedded, the bar's sun / moon picks one)
  units: 'px', // what font size and line height show in
  wiggle: 2, // shakes to hide Scootch, or 0 for off
  block: ['links', 'buttons', 'hovers'],
  send: 'file', // 'file' | 'mcp' | 'webhook': notes are always saved to the file; the others add to it
  webhook: '',
  webhookEach: false, // post each note as it's made, or from the list's Send
  ink: null, // the sketch colour picked while drawing, or null for the accent
  layout: 'bar', // 'bar': the bar at the bottom, the panel only for what's picked; 'panel': the side panel with its bar on top
}
const CHOICES = {
  theme: ['page', 'light', 'dark'],
  units: ['px', 'rem', 'em'],
  wiggle: [2, 3, 0],
  send: ['file', 'mcp', 'webhook'],
  layout: ['bar', 'panel'],
}
// A setting saved by an older Scootch, or by hand, that isn't one of the choices goes back to its default
export function cleanSettings(saved) {
  const s = { ...DEFAULT_SETTINGS }
  if (!saved || typeof saved !== 'object') return s
  for (const [key, list] of Object.entries(CHOICES)) if (list.includes(saved[key])) s[key] = saved[key]
  if (Array.isArray(saved.block)) s.block = BLOCKS.map(([v]) => v).filter((v) => saved.block.includes(v))
  if (typeof saved.webhook === 'string') s.webhook = saved.webhook
  if (typeof saved.webhookEach === 'boolean') s.webhookEach = saved.webhookEach
  if (typeof saved.ink === 'string' && (typeof CSS === 'undefined' || CSS.supports('color', saved.ink))) s.ink = saved.ink
  return s
}

// The unit font size and line height show in (the Units setting), for the fields deep in the panel
export const UnitsContext = createContext('px')

export const MCP_COMMAND = 'claude mcp add scootch -- npx scootch mcp'

// ---- The page ----

// The two layouts, drawn like the Tokens page's surfaces: the page as a tile on the background, and
// Scootch's pieces as surfaces on it, lifted by their shadow
function LayoutDrawing({ kind }) {
  return (
    <span className="sc-layout-page" data-kind={kind} aria-hidden>
      <span className="sc-layout-panel" />
      {kind === 'bar' && <span className="sc-layout-bar" />}
    </span>
  )
}

const LAYOUTS = [
  ['bar', 'Bottom bar'],
  ['panel', 'Side panel'],
]

// Pick a layout by its drawing. Like the panel's tabs: grey until hovered, the picked one on a grey fill
export function LayoutPicker({ value, onChange }) {
  return (
    <div className="sc-layouts" role="radiogroup" aria-label="Layout">
      {LAYOUTS.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={value === v} className="sc-layout" onClick={() => onChange(v)}>
          <LayoutDrawing kind={v} />
          <span className="sc-layout-label">{label}</span>
        </button>
      ))}
    </div>
  )
}

function Section({ title, tight, children }) {
  return (
    <section className="sc-section" data-tight={tight || undefined}>
      {title && <h3 className="sc-heading">{title}</h3>}
      {children}
    </section>
  )
}

// A label on the left, its control on the right. help: what it does, in a tooltip on the ⓘ after the
// label (it can be reached with Tab, and is read out). hug: as tall as its content, not a control's height
function Row({ label, help, name, hug, children }) {
  return (
    <div className="sc-set-row" data-hug={hug || undefined}>
      <span className="sc-label">
        {label}
        {help && (
          <Tooltip content={help}>
            <button className="sc-set-help sc-ui-hit" aria-label={`About ${name ?? label}`}>
              <Info size={12} />
            </button>
          </Tooltip>
        )}
      </span>
      {children}
    </div>
  )
}

// A choice: the value in black with a caret, opening a list from the panel's right edge. Every list is
// the same Select, so every one opens the same width. options: [[value, label]]; multiple: an array of values
function Choice({ label, help, value, options, onChange, multiple, placeholder }) {
  return (
    <Row label={label} help={help}>
      <Select
        aria-label={label}
        align="end"
        multiple={multiple}
        placeholder={placeholder}
        value={value}
        onValueChange={onChange}
        options={options.map(([v, l]) => ({ value: v, label: l }))}
      />
    </Row>
  )
}

// Copies a value: the same look as a choice, with the copy icon where the caret would be
function CopyValue({ value }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked: the command is in the ⓘ beside the label
    }
  }
  return (
    <button className="sc-ui-select-trigger" onClick={copy}>
      <span className="sc-ui-select-value">{copied ? 'Copied' : 'Copy command'}</span>
      <span className="sc-ui-select-icon">{copied ? <Tick size={12} /> : <Copy size={12} />}</span>
    </button>
  )
}

// What happens to notes, for each place they can go
const SEND_HELP = {
  file: 'Saved to .notes/notes.json, where you or an agent read them, reply and mark them resolved.',
  mcp: 'Saved to .notes/notes.json, and agents read, answer and resolve them through Scootch’s MCP server.',
  webhook: 'Saved to .notes/notes.json, and posted as JSON to your URL by the dev server.',
}

// Each key is a keycap; a word in [brackets] is said, not pressed
// The shortcuts, in the bar's order left to right (inspect, draw | rulers, dock), then light or dark,
// settings and the rest. The same in both layouts
const SHORTCUTS = [
  ['Inspect', ['⇧', 'V']],
  ['Draw', ['⇧', 'P']],
  ['Rulers', ['⇧', 'R']],
  ['Dock', ['⇧', 'D']],
  ['Light/Dark', ['⇧', 'T']],
  ['Settings', ['⇧', ',']],
  ['Close', ['Esc']],
  ['Use the page', ['[hold]', '⌥']],
  ['Show or hide', ['⌥', 'I']],
  ['Wiggle to hide', ['⌘', '[wiggle]']],
]
const SYMBOLS = new Set(['⌘', '⌥', '⇧', '⌃'])

function Keys({ keys }) {
  return (
    <span className="sc-keycaps">
      {keys.map((k) =>
        k.startsWith('[') ? (
          <span key={k} className="sc-keyword">
            {k.slice(1, -1)}
          </span>
        ) : (
          <kbd key={k} className="sc-ui-kbd" data-symbol={SYMBOLS.has(k) || undefined}>
            {k}
          </kbd>
        ),
      )}
    </span>
  )
}

const Cmd = ({ children }) => (
  <>
    <span className="sc-symbol">⌘</span> + {children}
  </>
)

// settings: as cleanSettings gives them; set(key, value) changes one. mcp: whether an agent has Scootch's
// MCP server running (null while it isn't known)
export default function SettingsPage({ settings, set, mcp = null, bar = false }) {
  const s = settings
  return (
    <div className="sc-scroll sc-settings">

      <Section title="Layout">
        <LayoutPicker value={s.layout} onChange={(v) => set('layout', v)} />
      </Section>

      <Section title="Preferences">
        <Choice
          label="Theme"
          help="Auto follows the page’s light or dark. Light or Dark keeps the panel in one. ⇧T flips between them."
          value={s.theme}
          onChange={(v) => set('theme', v)}
          options={[
            ['page', 'Auto (Page)'],
            ['light', <span className="sc-option-icon">Light<Sun size={12} /></span>],
            ['dark', <span className="sc-option-icon">Dark<Moon size={12} /></span>],
          ]}
        />
        <Choice
          label="Units"
          help="What font size and line height show in. Each field can still switch on its own."
          value={s.units}
          onChange={(v) => set('units', v)}
          options={[['px', 'px'], ['rem', 'rem'], ['em', 'em']]}
        />
        <Choice
          label="Wiggle to hide"
          help="Hold ⌘ and shake the mouse left and right to hide Scootch completely, through reloads. Shake again, or press ⌥I, to bring it back."
          value={String(s.wiggle)}
          onChange={(v) => set('wiggle', Number(v))}
          options={[['2', <Cmd key="2">2 shakes</Cmd>], ['3', <Cmd key="3">3 shakes</Cmd>], ['0', 'Off']]}
        />
        <Choice
          label="Block interactions"
          help="The picked ones don’t react while Scootch is open, so a click only selects. Hold ⌥ to use the page."
          multiple
          placeholder="None"
          value={s.block}
          onChange={(v) => set('block', BLOCKS.map(([b]) => b).filter((b) => v.includes(b)))}
          options={BLOCKS}
        />
      </Section>

      <Section title="MCP & webhooks">
        <Choice label="Send to" help={SEND_HELP[s.send]} value={s.send} onChange={(v) => set('send', v)} options={[['file', 'File'], ['mcp', 'MCP'], ['webhook', 'Webhook']]} />
        {s.send === 'mcp' && (
          <Row
            name="Claude Code"
            help={
              <>
                Copies <code>{MCP_COMMAND}</code>. Run it in your app’s folder to add Scootch to Claude Code.
              </>
            }
            label={
              <>
                Claude Code
                <span className="sc-set-status" data-on={!!mcp} title={mcp ? 'Connected' : 'Not connected'}>
                  <span className="sc-ui-sr-only">{mcp ? 'Connected' : 'Not connected'}</span>
                </span>
              </>
            }
          >
            <CopyValue value={MCP_COMMAND} />
          </Row>
        )}
        {s.send === 'webhook' && (
          <>
            <Row label="URL">
              <input className="sc-set-input" type="url" aria-label="Webhook URL" placeholder="https://" value={s.webhook} onChange={(e) => set('webhook', e.target.value.trim())} />
            </Row>
            <Choice
              label="Send"
              help={s.webhookEach ? 'Every new note is posted as it’s made.' : 'Notes are posted when you press Send under the list.'}
              value={s.webhookEach ? 'each' : 'list'}
              onChange={(v) => set('webhookEach', v === 'each')}
              options={[['each', 'Each note'], ['list', 'From the list']]}
            />
          </>
        )}
      </Section>

      <Section title="Shortcuts" tight>
        <dl className="sc-keys">
          {SHORTCUTS.map(([what, keys]) => (
            <div key={what} className="sc-key">
              <dt className="sc-label">{what}</dt>
              <dd>
                <Keys keys={keys} />
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* Last, the version. The bottom bar's panel has it at its top already */}
      {!bar && (
        <Section>
          <Row label="Version" hug>
            <span className="sc-version">v {VERSION}</span>
          </Row>
        </Section>
      )}
    </div>
  )
}
