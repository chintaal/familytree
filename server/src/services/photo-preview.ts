import sharp from "sharp";
import type { PhotoRect } from "@ft/shared";
import { photoBytes, photoHash } from "../db/photos.ts";

const cache = new Map<string, Buffer>();
const maxCacheBytes = 24 * 1024 * 1024;
let cacheBytes = 0;

/** Rebuildable, metadata-free previews. Byte identity and framing determine the cache key. */
export async function photoPreview(id: string, width: number, crop: PhotoRect | null) {
  const hash = photoHash(id);
  if (!hash) return null;
  const key = JSON.stringify([hash, width, crop]);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const original = photoBytes(hash);
  if (!original) return null;
  const pipeline = sharp(original, { limitInputPixels: 64_000_000 }).autoOrient();
  if (crop) {
    const { autoOrient: dimensions } = await pipeline.metadata();
    const left = Math.min(dimensions.width - 1, Math.floor(crop.x * dimensions.width));
    const top = Math.min(dimensions.height - 1, Math.floor(crop.y * dimensions.height));
    pipeline.extract({
      left,
      top,
      width: Math.min(
        dimensions.width - left,
        Math.max(1, Math.round(crop.width * dimensions.width)),
      ),
      height: Math.min(
        dimensions.height - top,
        Math.max(1, Math.round(crop.height * dimensions.height)),
      ),
    });
  }
  const bytes = await pipeline
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  // Requests can finish out of order for the same image.
  if (!cache.has(key)) {
    cache.set(key, bytes);
    cacheBytes += bytes.byteLength;
    for (const [oldKey, oldBytes] of cache) {
      if (cacheBytes <= maxCacheBytes) break;
      cache.delete(oldKey);
      cacheBytes -= oldBytes.byteLength;
    }
  }
  return bytes;
}
