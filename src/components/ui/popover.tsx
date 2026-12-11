"use client"

import * as React from "react"
import { Popover as SdkPopover, PopoverContent as SdkContent, PopoverTrigger as SdkTrigger } from "@ui-sdk/react/popover"

import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup, type GlassPopup } from "@/components/liquid-glass/glass-popup"
import { cn } from "@/lib/utils"

/**
 * The app's popover, drawn with the Liquid Glass popup: the screen's own trigger becomes the glass
 * anchor and the content swells out of it as one body of glass (the kit's GlassPopup building
 * block, as GlassSelect uses it). Screens keep the shadcn parts and props.
 */

const PopupContext = React.createContext<GlassPopup | null>(null)

type PopoverProps = {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  modal?: boolean
  children?: React.ReactNode
}

function Popover({ open, defaultOpen, onOpenChange, children }: PopoverProps) {
  const popup = useGlassPopup()
  return (
    <SdkPopover open={open} defaultOpen={defaultOpen} onOpenChange={(next: boolean) => onOpenChange?.(next)}>
      <PopupContext.Provider value={popup}>{children}</PopupContext.Provider>
    </SdkPopover>
  )
}

type TriggerProps = { asChild?: boolean; children?: React.ReactNode; className?: string; disabled?: boolean }

function PopoverTrigger({ asChild, children, className, disabled }: TriggerProps) {
  const popup = React.useContext(PopupContext)
  const anchor = popup ? <GlassPopupAnchor popup={popup} /> : null
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ className?: string; children?: React.ReactNode; variant?: string }>
    // A ghost or link button (a toolbar's) stays plain at rest, as its neighbours do; the glass
    // shows only while the popup swells out of it.
    const quiet = child.props.variant === "ghost" || child.props.variant === "link"
    // The anchor's glass is drawn in its first child, which must sit in a positioned control.
    const host = React.cloneElement(
      child,
      {
        "data-glass-host": "",
        className: cn(
          "relative",
          quiet && "[&>canvas]:opacity-0! [&>canvas]:transition-opacity data-[open]:[&>canvas]:opacity-100!",
          child.props.className,
        ),
      } as Record<string, unknown>,
      anchor,
      child.props.children,
    )
    return <SdkTrigger render={host} disabled={disabled} />
  }
  return (
    <SdkTrigger data-glass-host="" disabled={disabled} className={cn("relative", className)}>
      {anchor}
      {children}
    </SdkTrigger>
  )
}

type ContentProps = {
  className?: string
  children?: React.ReactNode
  align?: "start" | "center" | "end"
  side?: "top" | "bottom" | "left" | "right"
  sideOffset?: number
  style?: React.CSSProperties
}

function PopoverContent({ className, children, align = "center", side = "bottom", sideOffset = 8, style }: ContentProps) {
  const popup = React.useContext(PopupContext)
  return (
    <SdkContent
      data-glass-popup=""
      data-glass-skip=""
      align={align}
      side={side}
      sideOffset={sideOffset}
      style={style}
      className={cn(
        "z-50 w-72 rounded-3xl p-4 text-popover-foreground outline-hidden data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900",
        className,
      )}
    >
      {popup && <GlassPopupSurface popup={popup} />}
      <div data-glass-list="" className="relative">
        {children}
      </div>
    </SdkContent>
  )
}

/** Kept for screens that import it; the popup positions itself against its trigger. */
const PopoverAnchor = ({ children }: { children?: React.ReactNode }) => <>{children}</>

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
