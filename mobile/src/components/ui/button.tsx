import { PressScale } from '@/components/press-scale';
import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { View, type PressableProps } from 'react-native';

const buttonVariants = cva('flex-row items-center justify-center gap-2 rounded-lg', {
  variants: {
    variant: {
      default: 'bg-primary',
      outline: 'border border-input bg-card',
      ghost: '',
    },
    size: {
      default: 'min-h-12 px-4 py-2',
      lg: 'min-h-14 px-6 py-3',
      icon: 'h-12 w-12 rounded-full',
    },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

const buttonTextVariants = cva('text-center text-base font-sans-semibold leading-5', {
  variants: {
    variant: { default: 'text-primary-foreground', outline: 'text-foreground', ghost: 'text-foreground' },
  },
  defaultVariants: { variant: 'default' },
});

type ButtonProps = Omit<PressableProps, 'children'> &
  VariantProps<typeof buttonVariants> & {
    /** Layout only, such as flex-1. */
    className?: string;
    children: React.ReactNode;
  };

function Button({ className, variant, size, children, ...props }: ButtonProps) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <PressScale className={cn(props.disabled && 'opacity-50', className)} role="button" {...props}>
        <View className={cn(buttonVariants({ variant, size }))}>{children}</View>
      </PressScale>
    </TextClassContext.Provider>
  );
}

export { Button };
