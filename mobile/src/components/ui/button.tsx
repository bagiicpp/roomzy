import { PressScale } from '@/components/press-scale';
import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { ActivityIndicator, View, type PressableProps } from 'react-native';

const buttonVariants = cva('flex-row items-center justify-center gap-2 rounded-lg', {
  variants: {
    variant: {
      default: 'bg-primary',
      outline: 'border border-input bg-card',
      ghost: '',
      destructive: 'bg-destructive',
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
    variant: {
      default: 'text-primary-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      destructive: 'text-destructive-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

type ButtonProps = Omit<PressableProps, 'children'> &
  VariantProps<typeof buttonVariants> & {
    /** Layout only, such as flex-1. */
    className?: string;
    /** A spinner takes the place of the label and the button can't be pressed. */
    loading?: boolean;
    children: React.ReactNode;
  };

function Button({ className, variant, size, loading = false, disabled, children, ...props }: ButtonProps) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <PressScale
        className={cn(disabled && 'opacity-50', className)}
        role="button"
        aria-busy={loading}
        disabled={disabled || loading}
        {...props}>
        <View className={cn(buttonVariants({ variant, size }))}>
          {/* Hidden, not removed, so the button keeps its size. */}
          <View className="shrink flex-row items-center justify-center gap-2" style={{ opacity: loading ? 0 : 1 }}>
            {children}
          </View>
          {loading && (
            <View className="absolute inset-0 items-center justify-center">
              <ActivityIndicator className={buttonTextVariants({ variant })} />
            </View>
          )}
        </View>
      </PressScale>
    </TextClassContext.Provider>
  );
}

export { Button };
