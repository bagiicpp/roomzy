import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, View } from 'react-native';

import { Group } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { SlowNotice } from '@/components/waiting';
import {
  FIXTURES,
  MAX_PICTURE_BYTES,
  pictureFailureOf,
  readListingPicture,
  type ListingPictureValues,
} from '@/lib/api';
import { useI18n, type Message } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** How a picture is shrunk before it is sent. */
const SENT_PICTURE = { longestSide: 1600, quality: 0.8 };

type Source = 'choose' | 'camera';

/** Under a field whose value was read from a listing picture. */
export function FromPicture({ no }: { no?: boolean }) {
  const { t } = useI18n();
  return (
    <View className="flex-row items-center gap-2">
      <Icon as={ImageIcon} size={16} />
      <Text className="flex-1 text-sm font-sans-medium">{t(no ? 'picture.markNo' : 'picture.mark')}</Text>
    </View>
  );
}

/** No picture is kept (CONTEXT.md decision 13): deletes the app's own copy, never the student's original. */
function discard(uri: string) {
  try {
    if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
  } catch {
    // The phone clears the cache itself.
  }
}

/** Upright (the loader applies the EXIF rotation), no larger than needed, and without metadata. */
async function shrink(uri: string): Promise<ArrayBuffer> {
  const { longestSide, quality } = SENT_PICTURE;
  // Bounds only ever shrink.
  const context = ImageManipulator.manipulate(uri, { maxWidth: longestSide, maxHeight: longestSide });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  context.release();
  image.release();
  try {
    return await (await fetch(saved.uri)).arrayBuffer();
  } finally {
    discard(saved.uri);
  }
}

/** `onRead` fills the form and says how many fields it filled. Remounting drops a picture still being read. */
export function PictureFill({ onRead }: { onRead: (values: ListingPictureValues) => number }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Source | null>(null);
  const [note, setNote] = useState<{ message: Message; failed?: boolean; settings?: boolean } | null>(null);
  const working = useRef(false); // set at once, so a double tap does nothing
  const dropped = useRef(false);
  // The newest callback, with the language the app is in when the answer arrives.
  const read = useRef(onRead);
  useEffect(() => {
    read.current = onRead;
  });

  function show(next: NonNullable<typeof note>) {
    setNote(next);
    AccessibilityInfo.announceForAccessibility(t(...next.message));
  }

  async function send(source: Source, uri: string) {
    setBusy(source);
    let body: ArrayBuffer;
    try {
      body = await shrink(uri);
    } catch {
      if (!dropped.current) show({ message: ['picture.failed.picture_not_accepted'], failed: true });
      return;
    } finally {
      discard(uri);
    }
    try {
      if (body.byteLength > MAX_PICTURE_BYTES) {
        show({ message: ['picture.failed.picture_too_large'], failed: true });
        return;
      }
      // Fixtures until the backend is live (api.ts throws without EXPO_PUBLIC_API_URL).
      const values = process.env.EXPO_PUBLIC_API_URL ? await readListingPicture(body) : FIXTURES.listingPicture;
      if (dropped.current) return;
      show({ message: [read.current(values) > 0 ? 'picture.filled' : 'picture.nothingNew'] });
    } catch (error) {
      if (!dropped.current) show({ message: [`picture.failed.${pictureFailureOf(error)}`], failed: true });
    }
  }

  async function run(task: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    try {
      await task();
    } catch {
      if (!dropped.current) show({ message: ['picture.failed.open'], failed: true });
    } finally {
      working.current = false;
      setBusy(null);
    }
  }

  const pick = (source: Source) =>
    run(async () => {
      setNote(null);
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          show({ message: ['picture.cameraDenied'], failed: true, settings: !permission.canAskAgain });
          return;
        }
      }
      // The system's photo picker needs no access to the gallery. No cropping, EXIF or base64 (the defaults).
      const launch = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await launch({ mediaTypes: ['images'] });
      if (!result.canceled) await send(source, result.assets[0].uri);
    });

  useEffect(() => {
    dropped.current = false;
    // Android may close the app while the camera is open; the photo is then waiting here.
    run(async () => {
      const result = await ImagePicker.getPendingResultAsync();
      if (result && 'assets' in result && result.assets) await send('camera', result.assets[0].uri);
    });
    return () => {
      dropped.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the form appears
  }, []);

  return (
    <Group>
      <View className="gap-1">
        <Text variant="h4">{t('picture.title')}</Text>
        <Text variant="muted">{t('picture.privacy')}</Text>
      </View>
      <View className="gap-3">
        {(['choose', 'camera'] as const).map((source) => (
          <Button
            key={source}
            variant="outline"
            aria-label={t(source === 'choose' ? 'picture.choose' : 'picture.take')}
            loading={busy === source}
            disabled={busy !== null && busy !== source}
            onPress={() => pick(source)}>
            <Icon as={source === 'choose' ? ImageIcon : Camera} size={20} />
            <Text className="shrink">{t(source === 'choose' ? 'picture.choose' : 'picture.take')}</Text>
          </Button>
        ))}
      </View>
      {busy && <SlowNotice />}
      {note && (
        <Text className={cn('text-sm', note.failed && 'text-destructive')}>{t(...note.message)}</Text>
      )}
      {note?.settings && (
        <Button variant="outline" onPress={() => Linking.openSettings()}>
          <Text>{t('picture.openSettings')}</Text>
        </Button>
      )}
    </Group>
  );
}
