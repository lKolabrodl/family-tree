import { stat } from 'node:fs/promises'
import sharp from 'sharp'
import { mediaPath } from './data.ts'

// Do not retain native file handles after conversion. The archive is edited in place.
sharp.cache(false)

// Keep only thumbnails in memory. In-flight requests for the same size share a decode.
export function imageStore(dir: string) {
  const thumbs = new Map<string, Buffer>()
  const pending = new Map<string, Promise<Buffer>>()
  const maxBytes = 16 * 1024 * 1024
  let bytes = 0

  return async (file: string, large: boolean, folder?: string) => {
    const path = await mediaPath(dir, 'photos', file, folder)
    const { mtimeMs, size } = await stat(path)
    const key = [path, mtimeMs, size, large].join('|')
    const hit = thumbs.get(key)
    if (hit) {
      thumbs.delete(key)
      thumbs.set(key, hit)
      return hit
    }
    const job = pending.get(key)
    if (job) return job
    const side = large ? 2048 : 288
    const promise = sharp(path).autoOrient()
      .resize(side, side, { fit: large ? 'inside' : 'cover', withoutEnlargement: true })
      .webp({quality: large ? 88 : 83}).toBuffer()
    pending.set(key, promise)
    try {
      const result = await promise
      if (!large) {
        thumbs.set(key, result)
        bytes += result.byteLength
        while (bytes > maxBytes) {
          const oldest = thumbs.keys().next().value!
          bytes -= thumbs.get(oldest)!.byteLength
          thumbs.delete(oldest)
        }
      }
      return result
    } finally { pending.delete(key) }
  }
}
