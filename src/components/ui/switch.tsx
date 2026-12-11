"use client"

import * as React from "react"

import { Switch as GlassSwitch } from "@/components/liquid-glass/controls/Switch"
import { useInnerAriaLabel } from "@/components/glass/fields"
import { cn } from "@/lib/utils"

/**
 * The app's switch, drawn as the Liquid Glass Switch. Keeps the Radix-style props the screens
 * already pass (`checked`, `onCheckedChange`, `disabled`); a visible label is optional.
 */
export type SwitchProps = {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  name?: string
  id?: string
  label?: string
  size?: "sm" | "md" | "lg"
  className?: string
  "aria-label"?: string
}

function Switch({ checked, defaultChecked, onCheckedChange, disabled, name, label = "", size = "sm", className, ...aria }: SwitchProps) {
  const ref = useInnerAriaLabel(label ? undefined : aria["aria-label"])
  return (
    <span ref={ref} className={cn("inline-flex shrink-0", className)}>
      <GlassSwitch checked={checked ?? defaultChecked ?? false} onChange={onCheckedChange} disabled={disabled} name={name} label={label} size={size} />
    </span>
  )
}

export { Switch }
