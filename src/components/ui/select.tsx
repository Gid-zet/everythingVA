"use client"

import * as React from "react"

import { SELECT_IN_FORM } from "@/components/glass/fields"
import { GlassSelect } from "@/components/liquid-glass/glass-select"

/**
 * The app's select, drawn as the Liquid Glass GlassSelect. Screens keep writing the shadcn
 * parts (`Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`…); `Select`
 * reads them and renders one glass select. The parts themselves render nothing.
 */

type ItemProps = { value: string; disabled?: boolean; children?: React.ReactNode; className?: string }
type TriggerProps = { className?: string; children?: React.ReactNode; "aria-label"?: string; id?: string }
type ValueProps = { placeholder?: React.ReactNode; children?: React.ReactNode }

function SelectTrigger(_: TriggerProps) {
  return null
}
function SelectValue(_: ValueProps) {
  return null
}
function SelectContent(_: { className?: string; children?: React.ReactNode; position?: string }) {
  return null
}
function SelectItem(_: ItemProps) {
  return null
}
function SelectGroup(_: { children?: React.ReactNode }) {
  return null
}
function SelectLabel(_: { children?: React.ReactNode; className?: string }) {
  return null
}
function SelectSeparator(_: { className?: string }) {
  return null
}
const SelectScrollUpButton = SelectSeparator
const SelectScrollDownButton = SelectSeparator

type Parts = { items: ItemProps[]; trigger?: TriggerProps; placeholder?: React.ReactNode }

function read(children: React.ReactNode, parts: Parts) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    const props = child.props as Record<string, unknown> & { children?: React.ReactNode }
    if (child.type === SelectItem) parts.items.push(props as unknown as ItemProps)
    else if (child.type === SelectTrigger) {
      parts.trigger = props as TriggerProps
      read(props.children, parts)
    } else if (child.type === SelectValue) parts.placeholder = (props as ValueProps).placeholder
    else if (child.type === SelectLabel || child.type === SelectSeparator) return
    else read(props.children, parts)
  })
  return parts
}

/** The width the old trigger asked for, kept for the glass (the kit's select is 256px by default). */
function widthOf(className = "") {
  if (/(^|\s)(w-full|flex-1|grow)(\s|$)/.test(className)) return "w-full!"
  const w = /(?:^|\s)((?:min-)?w-\S+)/.exec(className)?.[1]
  return w ? `${w}!` : "w-full!"
}

export type SelectProps = {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  name?: string
  children?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

function Select({ value, defaultValue, onValueChange, disabled, name, children }: SelectProps) {
  const { items, trigger, placeholder } = read(children, { items: [] })
  const label = trigger?.["aria-label"] ?? name ?? "Choose"
  return (
    <GlassSelect
      label={<span className="sr-only">{label}</span>}
      options={items.map((i) => ({ value: i.value, label: i.children, disabled: i.disabled }))}
      value={value === undefined ? undefined : value || null}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next)
      }}
      placeholder={typeof placeholder === "string" ? placeholder : undefined}
      disabled={disabled}
      name={name}
      className={`gap-0! ${SELECT_IN_FORM} ${widthOf(trigger?.className)}`}
    />
  )
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
}
