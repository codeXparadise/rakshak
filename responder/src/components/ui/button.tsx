import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-transparent text-sm font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-accent-primary text-accent-primary-foreground hover:bg-accent-primary-hover",
        dark: "bg-strong text-surface hover:bg-strong/90",
        outline: "border-border-strong bg-surface text-strong hover:bg-surface-subtle",
        secondary: "bg-surface-subtle text-strong hover:bg-border-default",
        ghost: "text-muted-ink hover:bg-surface-subtle hover:text-strong",
      },
      size: {
        default: "min-h-[42px] px-4 py-2",
        sm: "min-h-[36px] px-3 py-1.5 text-xs",
        lg: "min-h-[48px] px-5 py-2.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
