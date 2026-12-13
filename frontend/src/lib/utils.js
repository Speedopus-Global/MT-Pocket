import { clsx } from "clsx";
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Inject Cloudinary responsive delivery transforms (`f_auto,q_auto` + optional width)
 * on public Cloudinary image URLs without altering non-Cloudinary URLs or already-transformed URLs.
 */
export function optimizeCloudinaryUrl(url, width) {
  if (typeof url !== 'string' || !url.startsWith('https://res.cloudinary.com/')) {
    return url;
  }
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;

  const rest = url.slice(idx + marker.length);
  const firstSegment = rest.split('/')[0] || '';
  if (firstSegment.includes('f_auto') || firstSegment.includes('w_')) {
    return url;
  }

  const transforms = ['f_auto', 'q_auto'];
  if (Number.isFinite(width) && width > 0) {
    transforms.push(`w_${Math.round(width)}`, 'c_limit');
  }
  return `${url.slice(0, idx + marker.length)}${transforms.join(',')}/${rest}`;
}
