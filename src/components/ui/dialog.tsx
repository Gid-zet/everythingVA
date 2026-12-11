"use client";

import * as React from "react";
import { Cross2Icon } from "@radix-ui/react-icons";
import {
  DialogClose as SdkClose,
  DialogDescription as SdkDescription,
  DialogTitle as SdkTitle,
} from "@ui-sdk/react/dialog";

import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTrigger,
} from "@/components/liquid-glass/glass-dialog";
import { cn } from "@/lib/utils";

/**
 * The app's dialog, drawn as the Liquid Glass GlassDialog: a frosted pane that rises over a dimmed
 * page. Screens keep the shadcn parts and props (`open`, `onOpenChange`, `asChild`…).
 */

type DialogProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  modal?: boolean;
  children?: React.ReactNode;
};

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  modal,
  children,
}: DialogProps) {
  return (
    <GlassDialog
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(next) => onOpenChange?.(next)}
      modal={modal}
    >
      {children}
    </GlassDialog>
  );
}

function DialogTrigger({
  asChild,
  children,
  className,
}: {
  asChild?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  if (asChild)
    return <GlassDialogTrigger asChild>{children}</GlassDialogTrigger>;
  return (
    <GlassDialogTrigger asChild>
      <button type="button" className={className}>
        {children}
      </button>
    </GlassDialogTrigger>
  );
}

function DialogClose({
  asChild,
  children,
  className,
  ...props
}: {
  asChild?: boolean;
  children?: React.ReactNode;
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  if (asChild && React.isValidElement(children))
    return <SdkClose render={children as React.ReactElement} />;
  return (
    <SdkClose className={className} {...(props as object)}>
      {children}
    </SdkClose>
  );
}

/** Kept for screens that import them; the glass dialog brings its own portal and dimmed backdrop. */
const DialogPortal = ({ children }: { children?: React.ReactNode }) => (
  <>{children}</>
);
const DialogOverlay = (_: { className?: string }) => null;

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
];

/**
 * The kit's controls measure themselves with getBoundingClientRect when they mount, which inside a
 * dialog is while the pane is still scaling in, so their glass comes out too small. Once the pane
 * has settled, one resize event has them measure again, and one scroll event has them picture
 * what is behind them again.
 */
function RemeasureWhenSettled() {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const pane = ref.current?.parentElement;
    if (!pane) return;
    let timer = 0;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        window.dispatchEvent(new Event("resize"));
        // A scroll in a box around glass has it picture the page again (see GlassBed).
        pane.dispatchEvent(new Event("scroll"));
      }, 50);
    };
    const onEnd = (e: Event) => e.target === pane && settle();
    pane.addEventListener("transitionend", onEnd);
    pane.addEventListener("animationend", onEnd);
    const fallback = window.setTimeout(settle, 700);
    return () => {
      pane.removeEventListener("transitionend", onEnd);
      pane.removeEventListener("animationend", onEnd);
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
    };
  }, []);
  return <span ref={ref} hidden />;
}

/**
 * Clear glass bends a picture of the page behind it, and the kit leaves the dialog out of that
 * picture, so the fields on a pane would bend the page behind the dialog: its text showed through
 * them. This plain surface lies under the pane, inside its edge, where the pictures see it: the
 * fields bend a calm surface the colour of the pane, while the pane's own rim still bends the page.
 * It follows the pane's box as it scales in and out, so it never shows past it.
 */
function GlassBed() {
  const probe = React.useRef<HTMLSpanElement>(null);
  React.useLayoutEffect(() => {
    const pane = probe.current?.parentElement;
    if (!pane) return;
    // A child of <body> itself, before everything else: the picture of the page leaves out
    // whatever lies in a box that misses the glass, and the dim and the pane (in the top layer)
    // stay over it.
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.className = "pointer-events-none fixed bg-background";
    document.body.prepend(el);
    let frame = 0;
    let still = 0;
    let last = "";
    const place = () => {
      const r = pane.getBoundingClientRect();
      const k = pane.offsetWidth ? r.width / pane.offsetWidth : 1;
      const inset = 12 * k;
      el.style.left = `${r.left + inset}px`;
      el.style.top = `${r.top + inset}px`;
      el.style.width = `${Math.max(0, r.width - 2 * inset)}px`;
      el.style.height = `${Math.max(0, r.height - 2 * inset)}px`;
      el.style.borderRadius = `${24 * k}px`;
      const key = `${r.left}:${r.top}:${r.width}:${r.height}`;
      still = key === last ? still + 1 : 0;
      last = key;
      // Every frame while the pane moves; it rests once it has been still for a moment.
      if (still < 20) frame = requestAnimationFrame(place);
    };
    const wake = () => {
      cancelAnimationFrame(frame);
      still = 0;
      frame = requestAnimationFrame(place);
    };
    place();
    const sizes = new ResizeObserver(wake);
    sizes.observe(pane);
    // Closing (and opening) show up as attributes on the pane.
    const states = new MutationObserver(wake);
    states.observe(pane, { attributes: true });
    window.addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      states.disconnect();
      window.removeEventListener("resize", wake);
      el.remove();
    };
  }, []);
  return <span ref={probe} hidden />;
}

/**
 * The dialog's contents. The kit keeps the pane overflow-visible for its glass edge, so a dialog
 * taller than the screen scrolls in here instead: then this box spans the whole pane, its padding
 * leaving room for the glass controls' shadows. Those shadows (canvases reaching past a control)
 * are not content: what it needs is measured from the boxes of its children, which leave them out.
 */
function DialogBody({ children }: { children?: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      // Layout boxes, not on-screen ones: the pane is scaled while it comes in.
      const kids = [...el.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement,
      );
      if (!kids.length) return setScrolls(false);
      const top = Math.min(...kids.map((c) => c.offsetTop));
      const bottom = Math.max(...kids.map((c) => c.offsetTop + c.offsetHeight));
      const s = getComputedStyle(el);
      const room =
        el.clientHeight -
        parseFloat(s.paddingTop) -
        parseFloat(s.paddingBottom);
      setScrolls(bottom - top > room + 1);
    };
    const sizes = new ResizeObserver(check);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
      check();
    };
    const content = new MutationObserver(watch);
    content.observe(el, { childList: true });
    watch();
    return () => {
      sizes.disconnect();
      content.disconnect();
    };
  }, []);
  return (
    <div
      ref={ref}
      className={cn(
        "flex min-h-0 flex-col gap-4",
        scrolls &&
          "mx-[-22px] mt-[-23px] mb-[-14px] overflow-x-hidden overflow-y-auto px-[22px] pt-[23px] pb-6",
      )}
    >
      {children}
    </div>
  );
}

function DialogContent({
  className,
  children,
  showClose = true,
}: {
  className?: string;
  children?: React.ReactNode;
  showClose?: boolean;
}) {
  const width = WIDTHS.find(([re]) => re.test(className ?? ""))?.[1] ?? "";
  return (
    <GlassDialogContent className={cn(width, className)}>
      <RemeasureWhenSettled />
      <GlassBed />
      <DialogBody>{children}</DialogBody>
      {showClose && (
        <SdkClose className="absolute top-5 right-5 rounded-full p-1 opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[#3291FF]">
          <Cross2Icon className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </SdkClose>
      )}
    </GlassDialogContent>
  );
}

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 pr-8 text-center sm:text-left",
      className,
    )}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
      className,
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

function DialogTitle({
  className,
  ...props
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <SdkTitle
      className={cn(
        "text-lg leading-none font-semibold tracking-tight",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <SdkDescription
      className={cn("text-sm opacity-70", className)}
      {...props}
    />
  );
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
};
