import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"

import { cn } from "@shared/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg whitespace-nowrap outline-ring transition-colors select-none focus-visible:outline-2 data-disabled:cursor-default [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground not-data-disabled:hover:bg-primary-hover not-data-disabled:active:bg-primary-active",
        outline:
          "border border-border bg-background text-foreground not-data-disabled:hover:bg-muted focus-visible:border-transparent not-data-disabled:active:bg-accent",
        // The design's "Ghost" with a green label
        ghost:
          "text-primary not-data-disabled:hover:bg-muted not-data-disabled:active:bg-accent",
        link: "text-primary not-data-disabled:active:text-primary-active data-disabled:text-disabled-foreground",
      },
      size: {
        default: "h-10 px-4 type-compact-strong",
        touch: "h-12 px-4 type-body-strong",
        // In a column of text. Pressed a little beside the words, it works too
        text: "relative h-5 rounded-sm type-body-strong after:absolute after:-inset-x-2 after:-inset-y-1.5",
      },
      isLoading: { true: "", false: "" },
    },
    compoundVariants: [
      {
        variant: ["default", "outline", "ghost"],
        isLoading: false,
        className:
          "data-disabled:bg-disabled data-disabled:text-disabled-foreground",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
      isLoading: false,
    },
  }
)

type ButtonProps = Omit<ButtonPrimitive.Props, "className"> &
  VariantProps<typeof buttonVariants> & {
    className?: string
    // Its request runs: it cannot be pressed, but keeps the focus
    isLoading?: boolean
  }

function Button({
  className,
  variant,
  size,
  isLoading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, isLoading, className }))}
      disabled={disabled || isLoading}
      focusableWhenDisabled={isLoading}
      {...props}
    >
      {isLoading && variant !== "link" && (
        <LoaderCircle
          size={16}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      )}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
