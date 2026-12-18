import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { decimal, t } from '@/lib/i18n';
import { Minus, Plus } from 'lucide-react-native';

type StepperProps = {
  label: string;
  value: number | null;
  min: number;
  max: number;
  step?: number;
  /** When set, stepping down from min clears the value (null, shown as "Not set"). */
  optional?: boolean;
  onChange: (value: number | null) => void;
};

export function Stepper({ label, value, min, max, step = 1, optional, onChange }: StepperProps) {
  const down = () => onChange(value! > min ? value! - step : null);
  const up = () => onChange(value === null ? min : Math.min(value + step, max));
  const shown = value === null ? t('common.notSet') : decimal(value);
  return (
    <View className="gap-2">
      <Label>{label}</Label>
      <View className="flex-row items-center gap-4">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('stepper.decrease', { label })}
          disabled={value === null || (!optional && value <= min)}
          onPress={down}>
          <Icon as={Minus} />
        </Button>
        <Text className="min-w-16 text-center" aria-label={t('stepper.value', { label, value: shown })}>
          {shown}
        </Text>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('stepper.increase', { label })}
          disabled={value !== null && value >= max}
          onPress={up}>
          <Icon as={Plus} />
        </Button>
      </View>
    </View>
  );
}
