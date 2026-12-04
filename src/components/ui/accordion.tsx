import * as React from "react"
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

const Accordion = AccordionPrimitive.Root

/**
 * `variant="card"` draws the item as its own Card (same surface, border and
 * radius), for a form split into collapsible sections. The default is a
 * divider line between items.
 */
function AccordionItem({
  className,
  variant = "divider",
  ref,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Item> & { variant?: "divider" | "card" }) {
  return (
    <AccordionPrimitive.Item
      ref={ref}
      className={cn(
        variant === "card"
          ? "rounded-xl border border-border bg-card px-4 text-card-foreground shadow"
          : "border-b border-border",
        className
      )}
      {...props}
    />
  )
}

function AccordionTrigger({
  className,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        ref={ref}
        className={cn(
          "flex flex-1 items-center justify-between py-4 text-sm font-medium transition-all hover:underline text-left [&[data-state=open]>svg]:rotate-180",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  )
}

function AccordionContent({
  className,
  allowOverflow = false,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Content> & {
  allowOverflow?: boolean;
}) {
  return (
    <AccordionPrimitive.Content
      ref={ref}
      className={cn(
        "text-sm data-[state=closed]:overflow-hidden data-[state=closed]:animate-accordion-up",
        allowOverflow
          ? "data-[state=open]:overflow-visible"
          : "overflow-hidden data-[state=open]:animate-accordion-down",
      )}
      {...props}
    >
      <div className={cn("pb-4 pt-0", className)}>{children}</div>
    </AccordionPrimitive.Content>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
