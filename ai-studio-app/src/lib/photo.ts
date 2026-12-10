/**
 * Turns the return photo into a SHA-256 fingerprint. Java rejects a hash that
 * was used before (InvalidReturnPhotoException), so one photo cannot prove two
 * returns. A small compressed copy is also sent so the committee can look at
 * the photo and confirm the box really came back.
 */
export async function sha256Hex(data: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Photo processing needs a secure connection. Open the website through HTTPS, or use localhost on this laptop.');
  }
  const buffer = await data.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** A small JPEG data URL (max 900 px, ~60-120 KB) for the committee gallery. */
export async function compressedJpegDataUrl(blob: Blob, max = 900, quality = 0.66): Promise<string> {
  // Fall back to an image element for phone browsers without bitmap decoding.
  let source: ImageBitmap | HTMLImageElement;
  let objectUrl: string | undefined;
  try {
    source = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('This photo format could not be read. Take or choose a JPEG or PNG photo.'));
        image.src = objectUrl!;
      });
      source = image;
    } catch (reason) {
      URL.revokeObjectURL(objectUrl);
      throw reason;
    }
  }
  const sourceWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sourceHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const scale = Math.min(1, max / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  try {
    if (!ctx) throw new Error('Photo processing is unavailable in this browser. Please try Chrome, Edge or Safari.');
    ctx.drawImage(source, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    if ('close' in source) source.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const BLOCKED_NAMES = /screenshot|screen[ _-]?shot|screen[ _-]?cap|snipping|istock|shutterstock|getty|wallpaper|download/i;

/** Quick client-side screening of a picked file before hashing. */
export function screenPhotoFile(file: File): string | null {
  if (!file.type.startsWith('image/')) return 'That file is not a photo.';
  if (file.size < 8 * 1024) return 'That image is too small to be a real camera photo.';
  if (file.size > 20 * 1024 * 1024) return 'That photo is over 20 MB. Take a normal camera photo.';
  if (BLOCKED_NAMES.test(file.name)) return 'Screenshots and downloaded images are not accepted. Take a photo at the stall.';
  return null;
}
