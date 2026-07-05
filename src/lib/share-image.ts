// Capture the offscreen ShareCard and hand it to the platform share path.
// Native: view-shot -> tmp PNG file -> expo-sharing sheet.
// Web: html-to-image on the card's DOM node -> anchor download.
import { Platform, type View } from 'react-native';
import type { RefObject } from 'react';

const PIXEL_RATIO = 3; // 360x640 layout -> 1080x1920 output

export async function shareCardImage(ref: RefObject<View | null>): Promise<void> {
  if (!ref.current) throw new Error('Share card is not mounted');

  if (Platform.OS === 'web') {
    const { toPng } = await import('html-to-image');
    // react-native-web renders the View as a DOM element.
    const node = ref.current as unknown as HTMLElement;
    const dataUrl = await toPng(node, { pixelRatio: PIXEL_RATIO, cacheBust: true });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'hillwise-ride.png';
    document.body.appendChild(a); // Firefox ignores click() on detached anchors
    a.click();
    document.body.removeChild(a);
    return;
  }

  const { captureRef } = await import('react-native-view-shot');
  const Sharing = await import('expo-sharing');
  if (!(await Sharing.isAvailableAsync())) return; // check before writing the tmp capture file
  const uri = await captureRef(ref, { format: 'png', quality: 1 });
  await Sharing.shareAsync(uri, { mimeType: 'image/png' });
}
