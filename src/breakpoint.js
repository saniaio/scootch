// Which breakpoint the window is in, worked out from the app's own CSS: every width its stylesheets'
// @media rules switch at. Nothing is set up and nothing is hardcoded to one design system. Where the app
// names its breakpoints as tokens (--breakpoint-m, --screen-md…), the name is given too.
//
// Docked, the panel narrows the page but not the window, and @media goes by the window. So while docked,
// the width conditions in the page's own stylesheets move up by the dock's width (shiftMedia), and the page
// lays out as it would in a window that narrow. Breakpoints are read from the original conditions, at the
// width the CSS now goes by. vw / vh units and the app's own matchMedia() still see the window.
import { tokenNames } from './tokens'

const UNIT = { px: 1, em: 16, rem: 16 }
const NUM = '(\\d*\\.?\\d+)(px|em|rem)'
const px = (n, unit) => parseFloat(n) * UNIT[unit]
// Where a layout starts: at the width itself for "from", one past it for "up to" (max-width: 1279 → 1280)
const from = (v) => Math.ceil(v)
const after = (v) => Math.floor(v) + 1

// The widths one media condition switches at
function edgesIn(text, out) {
  for (const m of text.matchAll(new RegExp(`(min|max)-width\\s*:\\s*${NUM}`, 'gi'))) out.add(m[1].toLowerCase() === 'min' ? from(px(m[2], m[3])) : after(px(m[2], m[3])))
  // The range forms: width >= 1024px, width < 768px
  for (const m of text.matchAll(new RegExp(`\\bwidth\\s*(>=|<=|>|<)\\s*${NUM}`, 'gi'))) out.add(m[1] === '>=' || m[1] === '<' ? from(px(m[2], m[3])) : after(px(m[2], m[3])))
  // And the other way round: 768px <= width
  for (const m of text.matchAll(new RegExp(`${NUM}\\s*(<=|<|>=|>)\\s*width\\b`, 'gi'))) out.add(m[3] === '<=' || m[3] === '>' ? from(px(m[1], m[2])) : after(px(m[1], m[2])))
}

// Every MediaList in the page's own stylesheets: @media and @import rules, and a sheet's own media
// (<link media>). Scootch's sheet and sheets from another origin are left out.
function eachMedia(cb) {
  const walk = (rules) => {
    for (const r of rules) {
      if (r.media?.mediaText) cb(r.media)
      try {
        if (r.styleSheet?.cssRules) walk(r.styleSheet.cssRules) // @import
        if (r.cssRules?.length) walk(r.cssRules)
      } catch {
        // a sheet from another origin
      }
    }
  }
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.id === 'scootch-styles') continue // Scootch's own
    try {
      if (sheet.media?.mediaText) cb(sheet.media)
      walk(sheet.cssRules)
    } catch {
      // cross-origin: nothing we can read
    }
  }
}

// Shifted media lists → their original text, so the edges and an undock always go by the original
const originals = new Map()
const textOf = (media) => originals.get(media) ?? media.mediaText
let shiftBy = 0

let cache = null
let sheetCount = -1

// Every width the page's stylesheets switch at, in order. Read again when a stylesheet is added or removed.
export function breakpointEdges() {
  if (cache && document.styleSheets.length === sheetCount) return cache
  const out = new Set()
  eachMedia((media) => edgesIn(textOf(media), out))
  sheetCount = document.styleSheets.length
  cache = [...out].filter((v) => v > 0 && v < 10000).sort((a, b) => a - b)
  return cache
}

// One media condition with every width moved up by d: (min-width: 1440px) → (min-width: 1784px),
// width >= 64em → width >= 1368px, 768px <= width → 1112px <= width
function shiftText(text, d) {
  const to = (n, unit) => `${+(px(n, unit) + d).toFixed(3)}px`
  return text
    .replace(new RegExp(`(min|max)-width(\\s*:\\s*)${NUM}`, 'gi'), (_, mm, sep, n, u) => `${mm}-width${sep}${to(n, u)}`)
    .replace(new RegExp(`\\bwidth(\\s*(?:>=|<=|>|<)\\s*)${NUM}`, 'gi'), (_, op, n, u) => `width${op}${to(n, u)}`)
    .replace(new RegExp(`${NUM}(\\s*(?:<=|<|>=|>)\\s*)width\\b`, 'gi'), (_, n, u, op) => `${to(n, u)}${op}width`)
}
const hasWidth = (text) => /(min|max)-width\s*:|\bwidth\s*[<>]|[<>]=?\s*width\b/i.test(text)

// Put every shifted condition back
function restoreMedia() {
  for (const [media, text] of originals) {
    try {
      media.mediaText = text
    } catch {
      // its sheet is gone (replaced by HMR)
    }
  }
  originals.clear()
}

// Shift every width condition by d (from the originals), or put them back with 0
function applyShift(d) {
  restoreMedia()
  if (!d) return
  eachMedia((media) => {
    const text = media.mediaText
    if (!hasWidth(text)) return
    const next = shiftText(text, d)
    if (next === text) return
    originals.set(media, text)
    media.mediaText = next
  })
}

// While docked: the page's @media goes by the page's width (the window less the dock), not the window's.
// Call with the dock's width; again when it changes; with 0 to put everything back. Stylesheets added or
// changed later (lazy CSS, HMR) are shifted as they come in.
let observer = null
export function shiftMedia(d) {
  if (typeof document === 'undefined') return
  shiftBy = d > 0 ? d : 0
  applyShift(shiftBy)
  if (!shiftBy) {
    observer?.disconnect()
    observer = null
    return
  }
  if (observer) return
  const again = () => shiftBy && applyShift(shiftBy)
  const isStyle = (n) => n?.nodeName === 'STYLE' || n?.nodeName === 'LINK'
  observer = new MutationObserver((list) => {
    let hit = false
    for (const m of list) {
      const t = m.target.nodeType === 3 ? m.target.parentNode : m.target
      if (isStyle(t) && t.id !== 'scootch-styles') hit = true
      for (const n of [...m.addedNodes, ...m.removedNodes]) {
        if (!isStyle(n) || n.id === 'scootch-styles') continue
        hit = true
        if (n.nodeName === 'LINK') n.addEventListener('load', again, { once: true }) // its rules arrive on load
      }
    }
    if (hit) again()
  })
  observer.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href', 'media'] })
}

// The app's named breakpoints: tokens like --breakpoint-m: 768px, widest first
function named() {
  const root = getComputedStyle(document.documentElement)
  const list = []
  for (const name of tokenNames()) {
    const m = name.match(/^--(?:breakpoints?|bp|screens?)-(.+)$/)
    const v = m && root.getPropertyValue(name).trim().match(new RegExp(`^${NUM}$`))
    if (v) list.push({ name: m[1], at: px(v[1], v[2]) })
  }
  return list.sort((a, b) => b.at - a.at)
}

// The breakpoint right now. from / to: the range of widths this layout holds for (null at either end).
// name: the app's own name for it, if it has one. width: the window. page: what the page has of it.
// Docked, the CSS goes by the window less the dock (shiftMedia), so the breakpoint does too.
export function currentBreakpoint() {
  const width = window.innerWidth
  const css = width - shiftBy
  const edges = breakpointEdges()
  const lower = edges.filter((e) => e <= css).pop() ?? null
  const upper = edges.find((e) => e > css)
  return {
    width,
    page: Math.round(document.documentElement.getBoundingClientRect().width),
    from: lower,
    to: upper ? upper - 1 : null,
    name: named().find((t) => t.at <= css)?.name ?? null,
  }
}

// "1024–1279", "up to 359", "1440 and up"; with the app's name in front where it has one
export function breakpointRange(b) {
  if (b.from === null && b.to === null) return 'no breakpoints'
  return b.from === null ? `up to ${b.to}` : b.to === null ? `${b.from} and up` : `${b.from}–${b.to}`
}
export const breakpointLabel = (b) => `${b.name ? `${b.name} · ` : ''}${breakpointRange(b)}`

// What a note records about where it was written: the breakpoint, the window's width, and the page's
// width when a docked panel or the rulers left it less (null otherwise, so an update clears an old one)
export function noteWhere() {
  const b = currentBreakpoint()
  return { breakpoint: breakpointLabel(b), width: b.width, pageWidth: b.page < b.width ? b.page : null }
}

// The same as a line of a note's text, for an agent reading it: "   at: l · 1440 and up (window 1500 wide)".
// null for a note saved before notes recorded it.
export const atLine = (w) =>
  w?.breakpoint ? `   at: ${w.breakpoint} (window ${w.width} wide${w.pageWidth ? `, page ${w.pageWidth}` : ''})` : null
