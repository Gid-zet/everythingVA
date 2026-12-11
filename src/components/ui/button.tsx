import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { GlassButton, type GlassButtonSize } from "@/components/liquid-glass/glass-button"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"

/** The plain look, still used by `ghost` and `link` buttons and by `buttonVariants()` consumers. */
const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * Filled buttons are Liquid Glass: tinted glass that keeps each variant's own colour.
 * `ghost` and `link` have no surface to turn into glass, so they stay plain.
 */
const glassColour = {
  default: "bg-primary text-primary-foreground",
  destructive: "bg-destructive text-destructive-foreground",
  secondary: "bg-secondary text-secondary-foreground",
  outline: "border border-border bg-background text-foreground",
} as const

const glassSize: Record<"default" | "sm" | "lg" | "icon", GlassButtonSize> = {
  default: "md",
  sm: "sm",
  lg: "lg",
  icon: "md",
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
  ref?: React.Ref<HTMLButtonElement>
}

function Button({ className, variant, size, asChild = false, isLoading = false, children, disabled, type, ...props }: ButtonProps) {
  const v = variant ?? "default"
  const s = size ?? "default"

  if (v === "ghost" || v === "link") {
    if (asChild) {
      // Slot needs exactly one child, so no spinner slot here.
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} {...props}>
          {children}
        </Slot>
      )
    }
    return (
      <button type={type} className={cn(buttonVariants({ variant, size, className }))} disabled={disabled || isLoading} {...props}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {children}
      </button>
    )
  }

  // An icon-only button is a circle of glass (the kit's `w-10 !px-0` at md).
  const glassClass = cn(glassColour[v], s === "icon" && "w-10 px-0!", className)
  if (asChild) {
    return (
      <GlassButton asChild material="tinted" size={glassSize[s]} className={glassClass} {...(props as object)}>
        {children}
      </GlassButton>
    )
  }
  return (
    <GlassButton
      material="tinted"
      size={glassSize[s]}
      className={glassClass}
      // A native <button> submits its form unless told otherwise; keep that.
      type={type ?? "submit"}
      disabled={disabled || isLoading}
      icon={isLoading ? <Loader2 className="animate-spin" /> : undefined}
      iconPosition="start"
      {...(props as Omit<React.ComponentProps<typeof GlassButton>, "children">)}
    >
      {children}
    </GlassButton>
  )
}

export { Button, buttonVariants }
