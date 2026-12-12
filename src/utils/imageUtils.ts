import { driveImageUrl } from '../lib/media';
/**
 * Compresses an image and converts it to a Base64 string.
 * @param file The file to compress.
 * @param maxWidth The maximum width of the compressed image.
 * @param maxHeight The maximum height of the compressed image.
 * @param quality The quality of the compressed image (0 to 1).
 * @returns A promise that resolves to the Base64 string.
 */
export const compressImage = (
  file: File,
  maxWidth: number = 800,
  maxHeight: number = 800,
  quality: number = 0.6
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height *= maxWidth / width;
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width *= maxHeight / height;
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        // Convert to Base64 with high quality but smaller size
        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedBase64);
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
};

import { backendUrl } from '../services/api';

/**
 * Resolves any image URL to a fully-qualified, loadable URL.
 *
 * Handles:
 *  - Full URLs (https://...)       → returned as-is
 *  - Base64 data URIs (data:...)   → returned as-is
 *  - Backend API paths (/api/...)  → prepends backendUrl for production
 *  - Local public paths (/images/) → returned as-is (served by Vite / Vercel)
 *  - Empty / undefined             → returns empty string
 *
 * `width` asks Cloudinary for an image sized for the slot it is going into. This matters more
 * than it sounds: measured on 2026-08-21, six course thumbnails came to 296 KB, one of them
 * 167 KB on its own — full-resolution photographs downloaded to paint a card 192px tall. Format
 * and quality were already being negotiated; the dimensions never were.
 *
 * `c_limit` is the important half of the pair. It shrinks an image that is larger than the slot
 * and leaves a smaller one alone, so a modest upload never gets stretched into a blurry one.
 */
export const resolveImageUrl = (url: string | undefined, width?: number): string => {
  if (!url) return '';

  // Full external URLs
  if (url.startsWith('http')) {
    url = driveImageUrl(url, width ?? 800);
    // Optimization: If it's a Cloudinary URL, inject auto-format and auto-quality
    if (url.includes('cloudinary.com') && url.includes('/upload/')) {
      const transform = width ? `f_auto,q_auto,w_${width},c_limit` : 'f_auto,q_auto';
      return url.replace('/upload/', `/upload/${transform}/`);
    }
    return url;
  }

  // Base64 data URIs — already usable
  if (url.startsWith('data:')) return url;

  // Backend-relative paths (e.g. /api/mentors/123/image) must be prefixed
  // with the backend origin in production (where frontend ≠ backend domain)
  if (url.startsWith('/api')) {
    return backendUrl ? `${backendUrl}${url}` : url;
  }

  // Everything else (e.g. /images/instagram/post3.jpg) is a local public asset
  return url;
};

/**
 * The same image at a given width, for the two CDNs course images actually come from.
 * Returns '' for anything else, so a caller can tell "no resized copy" from "a URL".
 */
const sizedCdnUrl = (url: string, width: number, extra = ''): string => {
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', `/upload/f_auto,q_auto${extra ? `:${extra}` : ''},w_${width},c_limit/`);
  }
  if (url.includes('images.unsplash.com')) {
    const u = new URL(url);
    u.searchParams.set('auto', 'format');
    u.searchParams.set('w', String(width));
    u.searchParams.set('q', extra === 'low' ? '20' : '70');
    return u.toString();
  }
  return '';
};

/**
 * A `srcset` so a phone downloads a 400px image instead of the 600px one a wide screen needs.
 * Empty when the image is not on a CDN that can resize it.
 */
export const resolveImageSrcSet = (url: string | undefined, widths: number[]): string => {
  if (!url || !url.startsWith('http')) return '';
  const parts = widths.map(w => [sizedCdnUrl(url, w), w] as const).filter(([u]) => u);
  return parts.length ? parts.map(([u, w]) => `${u} ${w}w`).join(', ') : '';
};

/**
 * A ~1 KB, 32px-wide copy of the image, shown blurred and stretched while the real one loads,
 * so a card shows its picture's colours at once instead of an empty box.
 */
export const resolveImagePlaceholder = (url: string | undefined): string => {
  if (!url || !url.startsWith('http')) return '';
  return sizedCdnUrl(url, 32, 'low');
};

export const MAX_IMAGE_SIZE_MB = 500;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

/**
 * Uploads a photograph to durable backend media storage.
 * Returns a public image path; the original file stays on the media volume.
 *
 * @param file     The image file to upload
 * @param folder   Sub-folder: 'mentors' | 'courses' | 'placed-students'
 * @param apiBase  API base URL (same as backendUrl from api.ts)
 * @returns        Secure Cloudinary CDN URL
 */
export const uploadImageToCDN = async (
  file: File,
  folder: 'mentors' | 'courses' | 'placed-students',
  apiBase: string = ''
): Promise<string> => {
  const formData = new FormData();
  formData.append('file', file);

  const { default: api } = await import('../services/api');
  const { trackUpload } = await import('../lib/uploads');
  return trackUpload(file.name, onUploadProgress => api.post<{url: string}>(
    apiBase ? `${apiBase}/api/upload/image?folder=${folder}` : `/upload/image?folder=${folder}`, formData,
    { onUploadProgress, timeout: 0 }
  ).then(response => response.data.url));
};

/**
 * ─────────────────────────────────────────────────────────────
 * OPTION B: ImgBB (100% free, no backend change needed!)
 * Uploads directly from browser, returns a permanent CDN URL.
 *
 * Setup (30 seconds):
 *   1. Go to https://api.imgbb.com  → Sign up free → copy API key
 *   2. Add to .env:  VITE_IMGBB_API_KEY=your_key_here
 *   3. In AdminMentors/AdminCourses replace:
 *        uploadImageToCDN(file, 'mentors', backendUrl)
 *      with:
 *        uploadImageToImgBB(file)
 * ─────────────────────────────────────────────────────────────
 */
export const uploadImageToImgBB = async (file: File): Promise<string> => {
  const apiKey = import.meta.env.VITE_IMGBB_API_KEY;
  if (!apiKey) throw new Error('Set VITE_IMGBB_API_KEY in your .env file');

  // Compress first (max 1024px, 85% quality) then upload
  const base64 = await compressImage(file, 1024, 1024, 0.85);
  const base64Data = base64.split(',')[1]; // strip "data:image/jpeg;base64,"

  const formData = new FormData();
  formData.append('image', base64Data);

  const res = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) throw new Error(`ImgBB upload failed (${res.status})`);

  const data = await res.json();
  return data.data.display_url as string; // Permanent HTTPS CDN URL
};
