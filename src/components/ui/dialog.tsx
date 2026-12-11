"use client"

import * as React from "react"
import { Cross2Icon } from "@radix-ui/react-icons"
import {
  DialogClose as SdkClose,
  DialogDescription as SdkDescription,
  DialogTitle as SdkTitle,
} from "@ui-sdk/react/dialog"

import { GlassDialog, GlassDialogContent, GlassDialogTrigger } from "@/components/liquid-glass/glass-dialog"
import { cn } from "@/lib/utils"

/**
 * The app's dialog, drawn as the Liquid Glass GlassDialog: a frosted pane that rises over a dimmed
 * page. Screens keep the shadcn parts and props (`open`, `onOpenChange`, `asChild`…).
 */

type DialogProps = {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  modal?: boolean
  children?: React.ReactNode
}

function Dialog({ open, defaultOpen, onOpenChange, modal, children }: DialogProps) {
  return (
    <GlassDialog open={open} defaultOpen={defaultOpen} onOpenChange={(next) => onOpenChange?.(next)} modal={modal}>
      {children}
    </GlassDialog>
  )
}

function DialogTrigger({ asChild, children, className }: { asChild?: boolean; children?: React.ReactNode; className?: string }) {
  if (asChild) return <GlassDialogTrigger asChild>{children}</GlassDialogTrigger>
  return (
    <GlassDialogTrigger asChild>
      <button type="button" className={className}>
        {children}
      </button>
    </GlassDialogTrigger>
  )
}

function DialogClose({ asChild, children, className, ...props }: { asChild?: boolean; children?: React.ReactNode; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  if (asChild && React.isValidElement(children)) return <SdkClose render={children as React.ReactElement} />
  return (
    <SdkClose className={className} {...(props as object)}>
      {children}
    </SdkClose>
  )
}

/** Kept for screens that import them; the glass dialog brings its own portal and dimmed backdrop. */
const DialogPortal = ({ children }: { children?: React.ReactNode }) => <>{children}</>
const DialogOverlay = (_: { className?: string }) => null

/**
 * Pane widths for the sizes screens ask for with `max-w-*` (the kit's pane is 28rem). Written out
 * in full so Tailwind generates them.
 */
const WIDTHS: [RegExp, string][] = [
  [/max-w-3xl/, "w-[min(48rem,calc(100%-2rem))]!"],
  [/max-w-2xl/, "w-[min(42rem,calc(100%-2rem))]!"],
  [/max-w-xl/, "w-[min(36rem,calc(100%-2rem))]!"],
  [/max-w-\[560px\]/, "w-[min(35rem,calc(100%-2rem))]!"],
  [/max-w-lg/, "w-[min(32rem,calc(100%-2rem))]!"],
]

/**
 * The kit's controls measure themselves with getBoundingClientRect when they mount, which inside a
 * dialog is while the pane is still scaling in, so their glass comes out too small. Once the pane
 * has settled, one resize event has them measure again.
 */
function RemeasureWhenSettled() {
  const ref = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const pane = ref.current?.parentElement
    if (!pane) return
    let timer = 0
    const settle = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 50)
    }
    const onEnd = (e: Event) => e.target === pane && settle()
    pane.addEventListener("transitionend", onEnd)
    pane.addEventListener("animationend", onEnd)
    const fallback = window.setTimeout(settle, 700)
    return () => {
      pane.removeEventListener("transitionend", onEnd)
      pane.removeEventListener("animationend", onEnd)
      window.clearTimeout(timer)
      window.clearTimeout(fallback)
    }
  }, [])
  return <span ref={ref} hidden />
}

function DialogContent({ className, children, showClose = true }: { className?: string; children?: React.ReactNode; showClose?: boolean }) {
  const width = WIDTHS.find(([re]) => re.test(className ?? ""))?.[1] ?? ""
  return (
    <GlassDialogContent className={cn(width, className)}>
      <RemeasureWhenSettled />
      {children}
      {showClose && (
        <SdkClose className="absolute right-5 top-5 rounded-full p-1 opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[#3291FF]">
          <Cross2Icon className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </SdkClose>
      )}
    </GlassDialogContent>
  )
}

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 pr-8 text-center sm:text-left", className)} {...props} />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />
)
DialogFooter.displayName = "DialogFooter"

function DialogTitle({ className, ...props }: { className?: string; children?: React.ReactNode }) {
  return <SdkTitle className={cn("text-lg font-semibold leading-none tracking-tight", className)} {...props} />
}

function DialogDescription({ className, ...props }: { className?: string; children?: React.ReactNode }) {
  return <SdkDescription className={cn("text-sm opacity-70", className)} {...props} />
}

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
