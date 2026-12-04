'use client'

// Comments for Scootch: pick an element, type in the comment box under its values, Enter, and a
// numbered marker stays pinned to where you clicked on it. Notes are saved in the project
// (.notes/notes.json, through /api/notes) and re-found by their CSS path after a reload.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CommentBox as LibraryCommentBox, Marker } from './system/index'
import { componentPath, cssPath, describe, newId } from './inspect'
import { noteWhere } from './breakpoint'
import { PEN, penPath } from './pen'

let API = '/api/notes'
// Set by <Scootch notesApi>
export const setNotesApi = (url) => {
  API = url
}
// Notes posted as JSON to a webhook. The dev server sends them (a browser can't post to most sites), so
// the webhook sees { source: 'scootch', page, notes }. Resolves to whether it took them.
export const sendToWebhook = (url, notes) =>
  json('POST', { webhook: url, page: location.pathname, notes }).then(
    (r) => !!r.ok,
    () => false,
  )

// Whether an agent has Scootch's MCP server running for this app (null: the dev server didn't say)
export const mcpRunning = () =>
  fetch(`${API}?mcp`)
    .then((r) => (r.ok ? r.json() : null))
    .then((r) => (r ? !!r.mcp : null))
    .catch(() => null)

const json = (method, body) =>
  fetch(API, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => {
    if (!r.ok) throw new Error(`Notes: ${r.status}`)
    return r.json()
  })

// A note: { id, page, kind: 'note' | 'changes' | 'sketch', path, fx, fy, comment, short, text, components,
//           status: 'open' | 'resolved', reply }. fx / fy place the marker inside the element (0–1 of its
// width / height), so it follows the element when the page moves. A sketch also has strokes: freehand
// lines drawn over the element, each a list of [fx, fy, t, p] points in the same 0–1 space (t: ms into the
// stroke; p: a pen's pressure, left out otherwise; older sketches have just [fx, fy]), and colors: each
// stroke's colour, or null for the accent. Saved through
// /api/notes to .notes/notes.json, where you (or an AI agent) read them, reply and mark them resolved.
// local: keep the notes in memory only and never call the API (the embedded panel on a public page,
// where there is no notes server). They last until the page is reloaded.
// onAdd(note): called once a new note is saved (a webhook that takes each note as it's made)
export function useNotes(watch, local = false, onAdd = null) {
  const onAddRef = useRef(onAdd)
  onAddRef.current = onAdd
  const [notes, setNotes] = useState([])
  const [error, setError] = useState('')
  const page = typeof window === 'undefined' ? '' : location.pathname
  const load = useCallback(() => {
    if (local) return
    fetch(`${API}?page=${encodeURIComponent(page)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list) => {
        setNotes(list)
        setError('')
      })
      .catch(() => setError('Notes need the dev server'))
  }, [page, local])
  useEffect(() => load(), [load])
  // While Scootch is open, pick up new replies
  useEffect(() => {
    if (!watch) return
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [watch, load])

  const add = async (el, fx, fy, comment, kind = 'note', extra = {}) => {
    const d = describe(el)
    // Where it was written: the breakpoint and the window's width, so a fix is made for that size and
    // not for all of them. pageWidth only when the page had less than the window (a docked panel, rulers).
    const note = {
      id: newId('n-'), // notes saved in the same ms (several elements adjusted at once) still differ
      page,
      kind,
      path: cssPath(el),
      fx,
      fy,
      comment,
      short: d.short,
      text: d.text,
      components: componentPath(el).join(' › '),
      status: 'open',
      at: new Date().toISOString(),
      ...noteWhere(),
      ...extra,
    }
    setNotes((list) => [...list, note])
    if (!local) {
      const saved = await json('POST', note).then(
        () => true,
        () => (setError('Couldn’t save: is the dev server running?'), false),
      )
      if (saved) onAddRef.current?.(note)
    }
    return note
  }
  const update = async (id, patch) => {
    setNotes((list) => list.map((n) => (n.id === id ? { ...n, ...patch } : n)))
    if (!local) await json('PATCH', { id, ...patch }).catch(() => setError('Couldn’t save'))
  }
  const remove = async (id) => {
    setNotes((list) => list.filter((n) => n.id !== id))
    if (!local) await json('DELETE', { id }).catch(() => setError('Couldn’t delete'))
  }
  return { notes, error, add, update, remove }
}

export const elementFor = (note) => {
  try {
    return document.querySelector(note.path)
  } catch {
    return null
  }
}

// Where a marker sits on screen: its spot inside the element (or nowhere if the element is gone)
function spotOf(el, fx = 0, fy = 0) {
  if (!el?.isConnected) return null
  const r = el.getBoundingClientRect()
  if (!r.width && !r.height) return null
  return { x: r.left + r.width * fx, y: r.top + r.height * fy }
}

// Re-renders every frame while on, so markers (and Scootch's boxes) keep up with scrolling and layout changes.
export function useFrame(on) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!on) return
    let id = 0
    const tick = () => {
      force((n) => n + 1)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [on])
}

// The numbered markers: one per item ({ n, kind: 'note' | 'sketch' | 'saved' | 'change', el, fx, fy, id }).
// The library's Marker: a note or sketch in the accent, an adjusted element in the text colour.
export function Markers({ items, activeId, onOpen }) {
  useFrame(items.length > 0)
  return (
    <div data-scootch className="sc-markers">
      {items.map((it) => {
        const spot = spotOf(it.el, it.fx, it.fy)
        if (!spot) return null
        return (
          <Marker
            key={it.id}
            n={it.n}
            kind={it.kind === 'change' || it.kind === 'saved' ? 'change' : 'note'}
            active={it.id === activeId}
            style={{ left: spot.x, top: spot.y }}
            onClick={() => onOpen(it)}
            title={it.kind === 'change' ? it.label : it.comment}
          />
        )
      })}
    </div>
  )
}

// The comment box in the panel, under the selected element's values: the library's CommentBox, with its
// notes so far (edit, delete, reopen, see the reply) and a box for a new one, ready to type the moment an
// element is picked. Saved adjustments show as such; their text is the changes, so it isn't edited here.
export function CommentBox({ notes, focusId, onAdd, onUpdate, onRemove, autoFocus = true }) {
  const shown = notes.map((n) => (n.kind === 'changes' ? { ...n, comment: 'Adjustments saved' } : n))
  const update = (id, patch) => {
    const n = notes.find((x) => x.id === id)
    if (n?.kind === 'changes' && 'comment' in patch) return
    onUpdate(id, patch)
  }
  return (
    <section className="sc-section sc-comment">
      <h4 className="sc-heading">Comment</h4>
      <LibraryCommentBox autoFocus={autoFocus} notes={shown} focusId={focusId} onAdd={onAdd} onChange={update} onRemove={onRemove} />
    </section>
  )
}

/* ---------- Sketches: draw on the page (⇧P), a comment per stroke if you like ---------- */

// Strokes are drawn in page coordinates (so they stay put while you scroll), then saved as fractions of
// one element's box, like a marker's spot, so the sketch follows that element when the page moves.

const pageRect = (el) => {
  const r = el.getBoundingClientRect()
  return { l: r.left + scrollX, t: r.top + scrollY, w: r.width, h: r.height }
}

// The element a sketch belongs to: the one under its first point, then up the tree until one holds
// the whole sketch (a few px of slack), or the body.
// The page's element at a point on screen, through Scootch's own layers (the drawing layer, the markers)
const pageUnder = (x, y) => document.elementsFromPoint(x, y).find((n) => !n.closest('[data-scootch]') && n !== document.documentElement)

// within: a CSS selector the anchor stays inside (embedded: the scope), so it never climbs out to the body
export function anchorFor(strokes, within = null) {
  const pts = strokes.flat()
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const box = { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) }
  // Through the drawing layer (and the markers) to the page underneath
  const under = (x, y) => pageUnder(x - scrollX, y - scrollY)
  let el = under(...pts[0]) ?? under((box.l + box.r) / 2, (box.t + box.b) / 2) ?? document.body
  const slack = 4
  while (el !== document.body && el.parentElement && !(within && el.matches(within))) {
    const r = pageRect(el)
    if (r.l - slack <= box.l && r.t - slack <= box.t && r.l + r.w + slack >= box.r && r.t + r.h + slack >= box.b) break
    el = el.parentElement
  }
  return el
}

// Strokes as fractions of the element's box, and where the marker goes (the middle of the sketch)
export function toRelative(strokes, el) {
  const r = pageRect(el)
  const f = (v) => Math.round(v * 10000) / 10000 // fine enough to stay sub-pixel on a tall page
  // Time and pressure (pen.js) come along as they are
  const rel = strokes.map((s) => s.map(([x, y, ...rest]) => [f(r.w ? (x - r.l) / r.w : 0), f(r.h ? (y - r.t) / r.h : 0), ...rest]))
  const pts = rel.flat()
  const mid = (i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2
  return { strokes: rel, fx: f(mid(0)), fy: f(mid(1)) }
}

// The layer the sketches live on, drawn over everything (the page, Scootch's boxes and markers, the
// rulers, the panel) and never taking the pointer itself. While drawing, a press that starts over the page
// (embedded: over the scope only) is caught on its way down and becomes a stroke, one finger or pen too;
// a press on Scootch's own parts (the panel, a marker) is theirs, and anywhere else is the page's, so an
// embedded panel's page keeps its links and buttons. The draft is kept until it's saved or cleared.
// canStart(el): whether a stroke may start over that element of the page (embedded: only over the scope)
// ink: the colour new strokes take (null: the accent); draftInk / onDraftInk: each draft stroke's colour.
// Strokes draw as a pen (pen.js): every point keeps when it was drawn and, from a pen, how hard.
// hoverStroke / selectedStroke: strokes picked out in the draw panel, by key, boxed on the page as inspect boxes an element
const anywhere = () => true
export function Sketches({ notes, draft, drawing, onDraft, canStart = anywhere, ink = null, draftInk = [], onDraftInk, hoverStroke = null, selectedStroke = null }) {
  useFrame(true) // follow scrolling and layout, like the markers
  const stroke = useRef(null)
  const started = useRef(0) // when the stroke began, so each point's time is counted from it
  const inkRef = useRef(ink)
  inkRef.current = ink
  const canStartRef = useRef(canStart)
  canStartRef.current = canStart

  const begin = (e) => {
    // The stroke itself, not the ref, goes into the update: it may run after the pointer has let go
    started.current = e.timeStamp
    const s = [point(e)]
    stroke.current = s
    onDraft((d) => [...d, s])
    onDraftInk?.((c) => [...c, inkRef.current])
  }
  // [x, y on the page, ms since the stroke began, a pen's pressure (left out for a mouse or finger)]
  const point = (ev) => {
    const p = [ev.clientX + scrollX, ev.clientY + scrollY, Math.round(ev.timeStamp - started.current)]
    if (ev.pointerType === 'pen') p.push(Math.round(ev.pressure * 100) / 100)
    return p
  }
  const extend = (e) => {
    // Every sample the pointer gave since the last frame, not just the latest, so fast strokes keep their shape
    const events = e.getCoalescedEvents?.() ?? []
    const next = [...stroke.current]
    for (const ev of events.length ? events : [e]) {
      const p = point(ev)
      const last = next[next.length - 1]
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 2) next.push(p) // skip hand jitter
    }
    if (next.length === stroke.current.length) return
    stroke.current = next
    onDraft((d) => [...d.slice(0, -1), next])
  }

  // A press that may start a stroke goes no further, so it isn't taken as a pick or a click; the drag is
  // followed on the window until it lets go.
  useEffect(() => {
    if (!drawing) return
    const root = document.documentElement
    root.dataset.scootchDrawing = ''
    let swallow = false // the click the browser sends after a stroke: not a pick, not a link
    const press = (e) => {
      swallow = false
      if (e.button !== 0 || e.target.closest?.('[data-scootch], .sc-ui-positioner')) return
      const el = pageUnder(e.clientX, e.clientY)
      if (!el || !canStartRef.current(el)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      swallow = true
      begin(e)
    }
    const move = (e) => stroke.current && extend(e)
    const release = () => (stroke.current = null)
    const click = (e) => {
      if (!swallow) return
      swallow = false
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    // A mouse's own down (its pointerdown already started the stroke) mustn't start a text selection
    const mouse = (e) => swallow && (e.preventDefault(), e.stopImmediatePropagation())
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('mousedown', mouse, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('click', click, true)
    return () => {
      delete root.dataset.scootchDrawing
      stroke.current = null
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('mousedown', mouse, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('click', click, true)
    }
  }, [drawing])

  const saved = notes
    .filter((n) => n.kind === 'sketch' && n.status !== 'resolved' && n.strokes)
    .flatMap((n) => {
      const el = elementFor(n)
      if (!el?.isConnected) return []
      const r = el.getBoundingClientRect()
      return n.strokes.map((s, i) => ({
        key: `${n.id}-${i}`,
        ink: n.colors?.[i],
        pts: s.map(([fx, fy, ...rest]) => [r.left + r.width * fx, r.top + r.height * fy, ...rest]),
      }))
    })
  const live = draft.map((s, i) => ({ key: `draft-${i}`, ink: draftInk[i], pts: s.map(([x, y, ...rest]) => [x - scrollX, y - scrollY, ...rest]) }))

  // Around a stroke (by key: `${note id}-${i}` saved, `draft-${i}` being drawn): its points, out by half
  // the pen's width and a little room
  const box = (key) => {
    const pts = [...saved, ...live].find((s) => s.key === key)?.pts
    if (!pts?.length) return null
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const pad = PEN.size / 2 + 4
    const left = Math.min(...xs) - pad
    const top = Math.min(...ys) - pad
    return { left, top, width: Math.max(...xs) + pad - left, height: Math.max(...ys) + pad - top }
  }
  const outline = (i, kind) => {
    const b = box(i)
    return (
      b && (
        <div data-scootch className={`sc-boxes sc-boxes-${kind}`}>
          <div className="sc-outline" style={b} />
        </div>
      )
    )
  }

  return (
    <>
      {selectedStroke != null && outline(selectedStroke, 'selected')}
      {hoverStroke != null && hoverStroke !== selectedStroke && outline(hoverStroke, 'hover')}
      <svg data-scootch className="sc-draw">
        {saved.map((s) => (
          <path key={s.key} className="sc-stroke" d={penPath(s.pts)} style={s.ink ? { fill: s.ink } : undefined} />
        ))}
        {live.map((s) => (
          <path key={s.key} className="sc-stroke" data-draft d={penPath(s.pts)} style={s.ink ? { fill: s.ink } : undefined} />
        ))}
      </svg>
    </>
  )
}

