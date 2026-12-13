import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

// Pick a picture and return it as a JPEG data URL, shrunk so it fits in storage.
// Must be called from a tap handler (browsers only open the file dialog on a
// user gesture). Returns null if cancelled.
//   square:  centre-crop to a square (the portrait, dog photos)
//   maxSide: longest edge in px (documents keep their full frame)
export interface PickOptions { square?: boolean; maxSide: number; quality: number }

export const pickPortrait = () => pickImage({ square: true, maxSide: 640, quality: 0.85 });
export const pickDogPhoto = () => pickImage({ square: true, maxSide: 640, quality: 0.85 });
// Documents must stay readable: no cropping, large enough to read a passport page.
export const pickDocument = () => pickImage({ maxSide: 1800, quality: 0.82 });

export async function pickImage(o: PickOptions): Promise<string | null> {
  if (Platform.OS === 'web') return pickWeb(o);
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Photo access was denied.');
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: !!o.square,
    aspect: o.square ? [1, 1] : undefined,
    quality: o.quality,
    base64: true,
  });
  if (res.canceled || !res.assets?.[0]?.base64) return null;
  return `data:image/jpeg;base64,${res.assets[0].base64}`;
}

function pickWeb(o: PickOptions): Promise<string | null> {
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
          const w = img.naturalWidth, h = img.naturalHeight;
          let sx = 0, sy = 0, sw = w, sh = h;
          if (o.square) { const side = Math.min(w, h); sx = (w - side) / 2; sy = (h - side) / 2; sw = sh = side; }
          const scale = Math.min(1, o.maxSide / Math.max(sw, sh));
          const outW = Math.max(1, Math.round(sw * scale)), outH = Math.max(1, Math.round(sh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = outW; canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no canvas');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, outW, outH);   // transparent PNGs → white, not black
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          const data = canvas.toDataURL('image/jpeg', o.quality);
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
