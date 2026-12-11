"use client";
/**
 * Native-shaped wrappers around the Liquid Glass kit (src/components/liquid-glass, kept verbatim).
 * They take the same props as the plain <select>, checkbox and date <input> they replace
 * (`value`, `onChange(e)`, `<option>` children…), so a screen swaps its control without
 * rewriting its state handling.
 */
import React from "react";
import { cn } from "@/lib/utils";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import { GlassDateReel } from "@/components/liquid-glass/glass-date-reel";
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";

/** The kit's select trigger is 48 px with 15 px text; in forms it matches the glass inputs (40 px, 16 px medium text). */
export const SELECT_IN_FORM =
  "[&>button]:h-10! [&>button]:gap-2! [&>button]:whitespace-nowrap! [&>button]:pl-4! [&>button]:text-base!";

/** A select the old code sized 32 px or less sat in a toolbar (the calendar's view picker): it stays that small. */
const SELECT_COMPACT =
  "[&>button]:h-8! [&>button]:gap-1.5! [&>button]:whitespace-nowrap! [&>button]:pr-2.5! [&>button]:pl-3! [&>button]:text-[13px]!";

/** UI SDK's select has no "empty" option; the empty string travels under this value. */
const EMPTY = "__empty__";

type Option = { value: string; label: React.ReactNode; disabled?: boolean };

/** Reads `<option>` elements (also inside fragments, arrays and `<optgroup>`) into options. */
function readOptions(children: React.ReactNode, out: Option[] = []): Option[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: unknown;
      children?: React.ReactNode;
      disabled?: boolean;
      label?: string;
    };
    if (child.type === "option") {
      const value =
        props.value === undefined
          ? String(React.Children.toArray(props.children).join(""))
          : String(props.value);
      out.push({
        value: value === "" ? EMPTY : value,
        label: props.children,
        disabled: props.disabled,
      });
    } else {
      readOptions(props.children, out);
    }
  });
  return out;
}

/** A stand-in for the change event a native control would have sent. */
function fakeEvent<T extends Element>(
  value: string,
  name?: string,
  checked?: boolean,
) {
  const target = {
    value,
    name: name ?? "",
    checked: !!checked,
    type: checked === undefined ? "text" : "checkbox",
  };
  return {
    target,
    currentTarget: target,
    preventDefault() {},
    stopPropagation() {},
  } as unknown as React.ChangeEvent<T>;
}

/** Native attributes the old control carried; the ones glass has no use for are ignored. */
type NativeRest<T> = Omit<
  React.HTMLAttributes<T>,
  "onChange" | "children" | "defaultValue" | "placeholder"
> & { required?: boolean; autoFocus?: boolean; form?: string };

/**
 * Of the old control's classes, the ones that place it in its layout (width, flex, margins,
 * responsive display). Its own look (padding, border, background, text size) gives way to the glass.
 */
export function layoutOf(className = "") {
  return className
    .split(/\s+/)
    .filter((c) =>
      /^(?:[a-z0-9-]+:)*-?(w-|min-w-|max-w-|flex-1|flex-none|grow|shrink|basis-|col-span|row-span|m[trblxy]?-|self-|justify-self-|hidden$|block$|inline-flex$|order-)/.test(
        c,
      ),
    )
    .join(" ");
}

/**
 * Classes for a box that holds a kit select in the old control's place: its layout classes (the last
 * width wins, as in Tailwind), full width when it had none. They go on a box of ours rather than on
 * the kit's select, whose own `w-64` would otherwise compete with them; the select fills the box.
 */
export function selectBoxOf(className = ""): {
  className: string;
  style?: React.CSSProperties;
} {
  const layout = layoutOf(className);
  // A width in px was sized for the old 14 px text: it is now the least the select takes, and it
  // grows to fit its value rather than wrap it.
  const fixed = /(^|\s)w-\[(\d+(?:\.\d+)?)px\](?=\s|$)/.exec(layout);
  if (fixed)
    return {
      className: cn("w-fit min-w-0", layout.replace(fixed[0], " ")),
      style: { minWidth: `${fixed[2]}px` },
    };
  return {
    className: cn(
      "min-w-0",
      /(^|\s|:)(w-|flex-1|grow)/.test(layout) ? "" : "w-full",
      layout,
    ),
  };
}

/**
 * The SDK shows the chosen option in the trigger as its plain text, so parts of a label laid out
 * side by side (a name, then an email) would run together ("Workama@…"). This puts a " · " between
 * them, for screen readers and the trigger only: the list shows the label as it was.
 */
export function spacedLabel(node: React.ReactNode): React.ReactNode {
  if (!React.isValidElement(node)) return node;
  const props = node.props as { children?: React.ReactNode };
  const kids = React.Children.toArray(props.children);
  if (kids.length === 1 && React.isValidElement(kids[0]))
    return React.cloneElement(node, {}, spacedLabel(kids[0]));
  if (kids.length < 2) return node;
  const out: React.ReactNode[] = [];
  let before = false;
  kids.forEach((kid, i) => {
    const text = hasText(kid);
    if (text && before)
      out.push(
        <span key={`gap-${i}`} className="sr-only">
          {" · "}
        </span>,
      );
    out.push(kid);
    before ||= text;
  });
  return React.cloneElement(node, {}, ...out);
}

function hasText(node: React.ReactNode): boolean {
  if (typeof node === "string") return node.trim() !== "";
  if (typeof node === "number") return true;
  if (!React.isValidElement(node)) return false;
  return React.Children.toArray(
    (node.props as { children?: React.ReactNode }).children,
  ).some(hasText);
}

export type GlassSelectFieldProps = NativeRest<HTMLSelectElement> & {
  value?: string | number | null;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  /** Visible label above the field; left out, it is read by screen readers only. */
  label?: React.ReactNode;
  "aria-label"?: string;
  name?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  children?: React.ReactNode;
  id?: string;
};

/** A drop-in for `<select>`: same `value` / `onChange` / `<option>` children, drawn as GlassSelect. */
export function GlassSelectField({
  value,
  onChange,
  label,
  name,
  disabled,
  placeholder,
  className,
  children,
  ...rest
}: GlassSelectFieldProps) {
  const aria = rest as { "aria-label"?: string };
  const options = readOptions(children);
  const current =
    value === undefined || value === null
      ? null
      : String(value) === ""
        ? EMPTY
        : String(value);
  const text = label ?? aria["aria-label"] ?? name ?? "Choose";
  return (
    <div {...selectBoxOf(className)}>
      <GlassSelect
        label={label ? text : <span className="sr-only">{text}</span>}
        options={options.map((o) => ({ ...o, label: spacedLabel(o.label) }))}
        value={options.some((o) => o.value === current) ? current : null}
        onValueChange={(next) =>
          onChange?.(
            fakeEvent<HTMLSelectElement>(
              next === null || next === EMPTY ? "" : next,
              name,
            ),
          )
        }
        placeholder={
          placeholder ??
          (options.find((o) => o.value === EMPTY)?.label as string | undefined)
        }
        disabled={disabled}
        name={name}
        className={`${label ? "" : "gap-0!"} ${/(^|\s)h-[5-8](\s|$)/.test(className ?? "") ? SELECT_COMPACT : SELECT_IN_FORM} w-full!`}
      />
    </div>
  );
}

export type GlassCheckboxFieldProps = Omit<
  NativeRest<HTMLInputElement>,
  "onChange"
> & {
  checked?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Called with the new state; for callers that don't want an event. */
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  name?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** The kit's controls take no aria-label; give it to the control inside `root` when there is no visible label. */
export function useInnerAriaLabel(label: string | undefined) {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(
      "button, [role=checkbox], [role=switch], input:not([type=hidden])",
    );
    if (el && label) el.setAttribute("aria-label", label);
  });
  return ref;
}

/** A drop-in for `<input type="checkbox">`: same `checked` / `onChange`, drawn as the glass Checkbox. */
export function GlassCheckboxField({
  checked,
  onChange,
  onCheckedChange,
  label = "",
  disabled,
  name,
  size = "sm",
  className,
  ...rest
}: GlassCheckboxFieldProps) {
  const ref = useInnerAriaLabel(
    label ? undefined : (rest as { "aria-label"?: string })["aria-label"],
  );
  return (
    <span ref={ref} className={`inline-flex shrink-0 ${layoutOf(className)}`}>
      <Checkbox
        checked={!!checked}
        onChange={(next) => {
          onCheckedChange?.(next);
          onChange?.(fakeEvent<HTMLInputElement>(next ? "on" : "", name, next));
        }}
        label={label}
        disabled={disabled}
        name={name}
        size={size}
      />
    </span>
  );
}

type DateType = "date" | "time" | "datetime-local";

export type GlassDateFieldProps = Omit<
  NativeRest<HTMLInputElement>,
  "onChange"
> & {
  type?: DateType;
  value?: string | number | readonly string[] | null;
  defaultValue?: string | number | readonly string[] | null;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Fires when the reel is put away, as a native input's blur does after editing. */
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  name?: string;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  required?: boolean;
};

/** How the field reads while closed: the value in the viewer's locale, or the placeholder. */
function formatValue(type: DateType, value: string) {
  const time = (hm: string) => {
    const [h = 0, m = 0] = hm.split(":").map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  };
  if (type === "time") return time(value);
  const [date = "", hm] = value.split("T");
  const [y = 2000, mo = 1, d = 1] = date.split("-").map(Number);
  const day = new Date(y, mo - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return type === "datetime-local" && hm ? `${day}, ${time(hm)}` : day;
}

/** Where an empty field's reel starts: now (today, 09:00), kept within min and max. */
function startFor(type: DateType, min?: string, max?: string) {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  let start =
    type === "time" ? "09:00" : type === "date" ? day : `${day}T09:00`;
  if (min && start < min) {
    // The next whole hour from `min`: when `min` is "now", `min` itself is past by the time the
    // value is checked (a snooze time must lie ahead).
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(min);
    if (type === "datetime-local" && m && m[3] !== "00") {
      const next = new Date(`${m[1]}T${m[2]}:00`);
      next.setHours(next.getHours() + 1);
      start = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:00`;
    } else start = min;
  }
  if (max && start > max) start = max;
  return start;
}

/**
 * A drop-in for `<input type="date" | "time" | "datetime-local">`: a glass button showing the value
 * that unfolds into a Date Reel. Same `value` / `onChange(e)` strings as the native input.
 */
export function GlassDateField({
  type = "date",
  value,
  defaultValue,
  onChange,
  onBlur,
  min,
  max,
  disabled,
  name,
  placeholder,
  className,
  required,
  ...rest
}: GlassDateFieldProps) {
  const aria = rest as { "aria-label"?: string };
  const mode = type === "datetime-local" ? "datetime" : type;
  const str = (x: unknown) => (x === null || x === undefined ? "" : String(x));
  const [own, setOwn] = React.useState(str(defaultValue));
  const v = value === undefined ? own : str(value);
  const latest = React.useRef(v);
  latest.current = v;
  const send = (next: string | null) => {
    setOwn(next ?? "");
    latest.current = next ?? "";
    onChange?.(fakeEvent<HTMLInputElement>(next ?? "", name));
  };
  const text = v
    ? formatValue(type, v)
    : (placeholder ?? (type === "time" ? "Set time" : "Set date"));
  return (
    <GlassPopover
      onOpenChange={(open: boolean) => {
        if (!open)
          onBlur?.(
            fakeEvent<HTMLInputElement>(
              latest.current,
              name,
            ) as unknown as React.FocusEvent<HTMLInputElement>,
          );
      }}
    >
      <GlassPopoverTrigger
        disabled={disabled}
        aria-label={aria["aria-label"]}
        className={`h-10! min-w-0 shrink! justify-start px-4! text-base! ${v ? "font-medium!" : "font-normal! opacity-70"} ${cn(layoutOf(className)).replace(/(^|\s)w-full(?=\s|$)/, "$1w-full flex-1")}`}
      >
        {text}
      </GlassPopoverTrigger>
      <GlassPopoverContent className="w-fit min-w-52">
        <GlassDateReel
          mode={mode}
          value={v || startFor(type, min, max)}
          onValueChange={(next) => send(next as string | null)}
          min={min}
          max={max}
          name={name}
          required={required}
          aria-label={aria["aria-label"] ?? (type === "time" ? "Time" : "Date")}
        />
        <div className="flex justify-end gap-2">
          {!required && v ? (
            <GlassPopoverClose onClick={() => send(null)}>
              Clear
            </GlassPopoverClose>
          ) : null}
          {/* An empty field shows where its reel starts; Done takes that as the choice. */}
          <GlassPopoverClose
            variant="solid"
            onClick={() => (v ? undefined : send(startFor(type, min, max)))}
          >
            Done
          </GlassPopoverClose>
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  );
}
