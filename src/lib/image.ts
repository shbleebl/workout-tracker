/** Scales (width, height) down so the longest side is at most `max`. Never scales up. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface ResizedImage {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Resizes a photo to a JPEG whose longest side is at most `max` pixels.
 * The photo is turned the right way up first (iPad photos store rotation
 * separately), so the saved file always displays correctly.
 */
export async function resizeImage(file: Blob, max = 1600, quality = 0.8): Promise<ResizedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const size = fitWithin(bitmap.width, bitmap.height, max);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process the photo');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error('Could not process the photo');
    // Free the canvas memory straight away (iPad Safari has a tight canvas limit).
    canvas.width = canvas.height = 0;
    return { blob, ...size };
  } finally {
    bitmap.close();
  }
}
