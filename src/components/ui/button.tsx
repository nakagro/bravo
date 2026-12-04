import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        // Dark mode hovers to a lighter gray, not the brand-red accent, which
        // read as a filled red button on every outline control.
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground dark:hover:bg-secondary dark:hover:text-secondary-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        accent:
          "bg-accent text-accent-foreground shadow hover:bg-accent/90",
        muted:
          "bg-muted text-muted-foreground shadow-sm hover:bg-muted/80",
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

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /**
   * Shows a spinner in place of the label's icon and disables the button
   * while an action runs. Keep the label as-is (e.g. "Save"); don't swap it
   * for "Saving...". Ignored with asChild.
   */
  loading?: boolean
}

function Button({ className, variant, size, asChild = false, loading = false, disabled, children, ref, ...props }: ButtonProps & { ref?: React.Ref<HTMLButtonElement> }) {
  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} {...{ disabled }}>
        {children}
      </Slot>
    )
  }
  return (
    <button
      // While loading, the spinner stands in for the label's own icon.
      className={cn(buttonVariants({ variant, size, className }), loading && "[&>svg:not(:first-child)]:hidden")}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner aria-hidden="true" />}
      {children}
    </button>
  )
}

export { Button, buttonVariants }
