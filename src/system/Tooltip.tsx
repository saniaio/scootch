'use client'
// Part of the design system Scootch is built on, copied in. This copy is replaced with every release.

// Tooltip: Base UI Tooltip. Wrap the trigger; `content` is the text. Extra clarity only (it doesn't show on touch).
// Tooltips share a delay: once one is open, moving to the next shows it straight away.
import type { ReactElement, ReactNode } from 'react'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'

type TooltipProps = {
  content: ReactNode
  children: ReactElement
  side?: 'top' | 'right' | 'bottom' | 'left'
  delay?: number
}

export default function Tooltip({ content, children, side = 'top', delay = 500 }: TooltipProps) {
  return (
    <BaseTooltip.Provider delay={delay}>
      <BaseTooltip.Root>
        <BaseTooltip.Trigger render={children} />
        <BaseTooltip.Portal>
          <BaseTooltip.Positioner className="sc-ui-positioner" side={side} sideOffset={6}>
            <BaseTooltip.Popup className="sc-ui-tooltip">{content}</BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  )
}
