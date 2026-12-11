"use client";

import * as React from "react";

import { GlassDateField, layoutOf } from "@/components/glass/fields";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  ref?: React.Ref<HTMLInputElement>;
  /** Inside the glass, before or after the text (an icon). */
  start?: React.ReactNode;
  end?: React.ReactNode;
}

/** Types the glass text field doesn't cover stay native inputs. */
const NATIVE = new Set([
  "file",
  "checkbox",
  "radio",
  "hidden",
  "range",
  "color",
]);

/**
 * The app's text input, drawn as the Liquid Glass GlassInput (date and time types unfold into a
 * Date Reel). `className` sizes the glass; the native props go to the input inside it.
 */
function Input({
  className,
  type,
  value,
  defaultValue,
  start,
  end,
  ...props
}: InputProps) {
  if (type && NATIVE.has(type)) {
    return (
      <input
        type={type}
        value={value}
        defaultValue={defaultValue}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  }
  if (type === "date" || type === "time" || type === "datetime-local") {
    return (
      <GlassDateField
        type={type as "date" | "time" | "datetime-local"}
        value={value === undefined ? undefined : String(value)}
        onChange={props.onChange}
        min={props.min === undefined ? undefined : String(props.min)}
        max={props.max === undefined ? undefined : String(props.max)}
        disabled={props.disabled}
        name={props.name}
        required={props.required}
        aria-label={props["aria-label"]}
        className={className}
      />
    );
  }
  // Compact fields (h-7/h-8, small text) stay 32 px; the rest are the kit's 40 px field.
  const compact = /(^|\s)(h-7|h-8|py-1|text-xs|text-\[1[12]px\])(\s|$)/.test(
    className ?? "",
  );
  const layout = layoutOf(className);
  return (
    <GlassInput
      type={type}
      size={compact ? "sm" : "md"}
      // No intrinsic width: the field can shrink in a flex row as far as a native input can.
      inputClassName="w-0"
      start={start}
      end={end}
      clearable={type === "search"}
      value={value === undefined ? undefined : String(value)}
      defaultValue={
        defaultValue === undefined ? undefined : String(defaultValue)
      }
      // Shrinks inside a flex row as a native input does (the kit's glass is shrink-0).
      className={cn(
        "min-w-0 shrink!",
        /(^|\s|:)(w-|flex-1|grow)/.test(layout) ? layout : cn("w-full", layout),
      )}
      {...(props as Omit<
        React.ComponentProps<typeof GlassInput>,
        "value" | "defaultValue" | "className" | "size"
      >)}
    />
  );
}

export { Input };
