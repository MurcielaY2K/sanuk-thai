import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

// Pick a photo and return it as a small square JPEG data URL (≈640px) so it
// fits comfortably in local storage. Returns null if cancelled. Must be called
// from a tap handler (browsers only open the file dialog on a user gesture).
const SIZE = 640;

export async function pickPortrait(): Promise<string | null> {
  if (Platform.OS === 'web') return pickWeb();
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Photo access was denied.');
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
    base64: true,
  });
  if (res.canceled || !res.assets?.[0]?.base64) return null;
  return `data:image/jpeg;base64,${res.assets[0].base64}`;
}

function pickWeb(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    let settled = false;
    const finish = (fn: () => void) => { if (!settled) { settled = true; input.remove(); fn(); } };
    input.addEventListener('cancel', () => finish(() => resolve(null)));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return finish(() => resolve(null));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          // Centre-crop to a square, then downscale.
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = (img.naturalWidth - side) / 2;
          const sy = (img.naturalHeight - side) / 2;
          const out = Math.min(SIZE, side);
          const canvas = document.createElement('canvas');
          canvas.width = out; canvas.height = out;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no canvas');
          ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
          const data = canvas.toDataURL('image/jpeg', 0.85);
          URL.revokeObjectURL(url);
          finish(() => resolve(data));
        } catch {
          URL.revokeObjectURL(url);
          finish(() => reject(new Error('Could not read that image.')));
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); finish(() => reject(new Error('That file isn’t a supported image.'))); };
      img.src = url;
    });
    document.body.appendChild(input);
    input.click();
  });
}
