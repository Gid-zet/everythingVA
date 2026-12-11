"use client"

import * as React from "react"

import { GlassCheckboxField } from "@/components/glass/fields"

/**
 * The app's checkbox, drawn as the Liquid Glass Checkbox. Keeps the Radix-style props the
 * screens already pass (`checked`, `onCheckedChange`, `disabled`).
 */
export type CheckboxProps = {
  checked?: boolean | "indeterminate"
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  name?: string
  id?: string
  label?: string
  className?: string
}

function Checkbox({ checked, onCheckedChange, disabled, name, label, className }: CheckboxProps) {
  return <GlassCheckboxField checked={checked === true} onCheckedChange={onCheckedChange} disabled={disabled} name={name} label={label} className={className} />
}

export { Checkbox }
