const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024;

/**
 * Compresses an uploaded or pasted image File client-side on an offscreen <canvas>
 * into a compact data URL (default max 320×320 bounding box, 0.82 quality) so
 * sessions with 50-100+ mobile photos remain fast and memory-safe.
 */
export async function compressImageFile(
  file: Blob,
  maxDimension: number = 320,
  quality: number = 0.82
): Promise<string> {
  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') {
    return dataUrl;
  }

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;
      if (naturalW <= 0 || naturalH <= 0) {
        reject(new Error('Image has invalid dimensions.'));
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        reject(new Error('Canvas 2D context is unavailable.'));
        return;
      }

      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        try {
          const webp = canvas.toDataURL('image/webp', quality);
          if (webp.startsWith('data:image/webp')) {
            resolve(webp);
            return;
          }
        } catch {
          // Fallback to JPEG below
        }

        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        reject(new Error('Failed to compress image.'));
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = dataUrl;
  });
}
