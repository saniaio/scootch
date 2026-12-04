'use client'

// Scootch: click any element to check its spacing, layout, type, fill and border against your tokens,
// edit them live, and leave notes. Dev only: renders nothing in production builds.
import Scootch from './Scootch'

export { Scootch }
export { configure } from './tokens'
// Your own values as a section in the panel, to tune while you look (see controls.js)
export { useControls } from './controls'

/**
 * An extra tab added to the panel alongside Inspect.
 * @typedef {Object} ScootchTab
 * @property {string} id   Unique identifier — used to restore the active tab on reload.
 * @property {string} label  Shown in the tab strip.
 * @property {() => import('react').ReactNode} render  The tab's content.
 */

/**
 * A tool in the bar that `<ScootchEmbed />` can be given.
 * @typedef {'draw' | 'rulers'} ScootchTool
 */

/**
 * Props accepted by `<Scootch />` and `<ScootchEmbed />`.
 * @typedef {Object} ScootchProps
 * @property {string} [notesApi]  URL of the notes endpoint (default: `'/api/notes'`). Wire up
 *   the Next.js or Vite handler from `scootch/next` or `scootch/vite` so notes persist to disk.
 * @property {Object} [tokens]  Token-prefix overrides. Pass only the groups to change, e.g.
 *   `{ space: ['--gap-'] }`. See `configure()` for the full list of groups.
 * @property {ScootchTab[]} [tabs]  Extra tabs shown in the panel alongside Inspect.
 * @property {string} [scope]  CSS selector: only elements inside it can be inspected
 *   (`ScootchEmbed` only; the rest of the page behaves as usual).
 * @property {string} [select]  CSS selector: auto-select a matching element when the panel opens.
 * @property {'light' | 'dark'} [theme]  Starting colour theme. Follows the page's theme by default.
 * @property {ScootchTool[]} [tools]  The bar's tools the panel has (`ScootchEmbed` only; none by
 *   default). The full Scootch always has them all. Dock and close are never in the embedded panel.
 * @property {string} [rulersUntil]  CSS selector (`ScootchEmbed` only): the rulers slide out, top and
 *   left, once this element's top has scrolled above the window, and back in when it returns. By default
 *   they go once all of `scope` has scrolled out of view.
 * @property {'bar' | 'panel'} [layout]  The bottom bar or the side panel, fixed in code. Wins over
 *   Settings › Layout (`Scootch` only).
 * @property {boolean} [startOpen]  With the side panel, open it on load instead of starting at the pill
 *   (`Scootch` only).
 */

// The panel as part of a page, for showing Scootch off (a marketing site, a docs page). It renders where
// you mount it, is always open, and runs in production too. `scope` is a CSS selector: only elements
// inside it can be picked, and the rest of the page behaves as usual. Notes stay in the browser. `tools`
// is which of the bar's tools it has: the page that shows it decides, without a new Scootch.
/** @param {ScootchProps} props */
export function ScootchEmbed(props) {
  return <Scootch {...props} embed />
}

/** @param {ScootchProps} props */
export default function DevScootch(props) {
  if (process.env.NODE_ENV !== 'development') return null
  return <Scootch {...props} />
}
