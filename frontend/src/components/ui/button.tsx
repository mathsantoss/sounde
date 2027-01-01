import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out outline-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-3.5',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-sm hover:brightness-110',
        destructive:
          'border border-destructive/40 bg-destructive/15 text-destructive-foreground hover:bg-destructive/25',
        outline:
          'border border-border bg-white/[0.04] text-foreground hover:border-white/25 hover:bg-white/[0.09]',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-white/20',
        ghost: 'text-muted-foreground hover:bg-white/[0.08] hover:text-foreground',
        glow: 'border border-cyan-400/35 bg-cyan-400/12 text-cyan-200 hover:bg-cyan-400/22',
      },
      size: {
        default: 'h-9 px-3 [@media(pointer:coarse)]:min-h-[44px]',
        sm: 'h-8 rounded-md px-2.5 text-[11px] [@media(pointer:coarse)]:min-h-[40px]',
        lg: 'h-11 rounded-xl px-4 text-sm',
        icon: 'size-9 [@media(pointer:coarse)]:size-11',
        'icon-sm': 'size-8 [@media(pointer:coarse)]:size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
