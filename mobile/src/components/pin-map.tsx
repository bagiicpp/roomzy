import { MapPin } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import MapView, { type LatLng } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { coveredCity } from '@/lib/apartment';
import { useI18n } from '@/lib/i18n';

/** Close enough to tell buildings apart. */
const ZOOM = 0.004;
const PIN = 48;
/** The pin's tip sits at 22 of the icon's 24 units. */
const TIP = (PIN * 22) / 24;

/** Which covered city a point is in, or that it is outside coverage. */
export function CityNote({ latitude, longitude }: LatLng) {
  const { t } = useI18n();
  const city = coveredCity(latitude, longitude);
  return city ? (
    <Text className="text-sm" aria-live="polite">
      {t('location.city', { city })}
    </Text>
  ) : (
    <View className="rounded-md bg-accent p-3" aria-live="polite">
      <Text className="text-sm">{t('location.outside')}</Text>
    </View>
  );
}

/** A full-screen map that moves under a fixed pin, so nothing competes with the drag (#82). */
export function PinMap({
  start,
  onClose,
  onConfirm,
}: {
  start: LatLng;
  onClose: () => void;
  onConfirm: (point: LatLng) => void;
}) {
  const { colorScheme = 'light' } = useColorScheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [point, setPoint] = useState<LatLng>({ latitude: start.latitude, longitude: start.longitude });
  const [moving, setMoving] = useState(false);
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduced ? 'none' : 'slide'}
      onRequestClose={onClose}>
      <View className="flex-1 bg-background">
        <View className="gap-1 px-5 pb-4" style={{ paddingTop: insets.top + 16 }}>
          <Text variant="h3">{t('location.adjust')}</Text>
          <Text className="text-muted-foreground">{t('location.hint')}</Text>
        </View>
        <View className="flex-1">
          <MapView
            style={{ flex: 1 }}
            userInterfaceStyle={colorScheme}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
            initialRegion={{ ...point, latitudeDelta: ZOOM, longitudeDelta: ZOOM }}
            onRegionChange={() => setMoving(true)}
            onRegionChangeComplete={({ latitude, longitude }) => {
              setPoint({ latitude, longitude });
              setMoving(false);
            }}
            accessibilityLabel={t('location.mapLabel')}
          />
          <View pointerEvents="none" aria-hidden className="absolute inset-0 items-center justify-center">
            {/* Lifted so the tip, not the middle of the icon, marks the point. */}
            <View style={{ transform: [{ translateY: PIN / 2 - TIP }] }}>
              <Icon as={MapPin} size={PIN} strokeWidth={1.5} color="#17202E" fill="#F6B91E" />
            </View>
          </View>
        </View>
        <View className="gap-3 border-t border-border px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          <CityNote {...point} />
          <View className="flex-row gap-3">
            <Button variant="outline" size="lg" className="flex-1" onPress={onClose}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            {/* The point is only known once the map stands still. */}
            <Button size="lg" className="flex-1" disabled={moving} onPress={() => onConfirm(point)}>
              <Text>{t('location.confirm')}</Text>
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
