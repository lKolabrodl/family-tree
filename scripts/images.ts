import {createHash} from 'node:crypto';
import {copyFile, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

type Variant = 'thumb' | 'large' | 'document';

export function imageBuilder(output: string, previous: string) {
  const pending = new Map<string, Promise<void>>();
  async function save(name: string, bytes: Buffer, variant: Variant) {
    const path = join(output, name);
    try {
      await copyFile(join(previous, name), path);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    const side = {thumb: 288, large: 2048, document: 4096}[variant];
    const webp = await sharp(bytes)
      .autoOrient()
      .resize(side, side, {fit: variant === 'thumb' ? 'cover' : 'inside', withoutEnlargement: true})
      .webp({quality: variant === 'thumb' ? 83 : 88})
      .toBuffer();
    await writeFile(path, webp);
  }
  return async (path: string, size: Variant) => {
    const bytes = await readFile(path);
    const key = digest(bytes);
    async function variant(kind: Variant) {
      const name = key + '-' + kind + '.webp';
      if (!pending.has(name)) pending.set(name, save(name, bytes, kind));
      await pending.get(name);
      return '/archive/media/' + name;
    }
    const thumbnail = await variant('thumb');
    return {thumbnail, url: size === 'thumb' ? thumbnail : await variant(size)};
  };
}
