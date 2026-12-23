import {createHash} from 'node:crypto';
import {copyFile, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

export function imageBuilder(output: string, previous: string) {
  const pending = new Map<string, Promise<void>>();
  async function save(name: string, bytes: Buffer, large: boolean) {
    const path = join(output, name);
    try {
      await copyFile(join(previous, name), path);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    const side = large ? 2048 : 288;
    const webp = await sharp(bytes)
      .autoOrient()
      .resize(side, side, {fit: large ? 'inside' : 'cover', withoutEnlargement: true})
      .webp({quality: large ? 88 : 83})
      .toBuffer();
    await writeFile(path, webp);
  }
  return async (path: string, album: boolean) => {
    const bytes = await readFile(path);
    const key = digest(bytes);
    async function variant(large: boolean) {
      const name = key + (large ? '-large' : '-thumb') + '.webp';
      if (!pending.has(name)) pending.set(name, save(name, bytes, large));
      await pending.get(name);
      return '/archive/media/' + name;
    }
    const thumbnail = await variant(false);
    return {thumbnail, url: album ? await variant(true) : thumbnail};
  };
}
