import {createHash} from 'node:crypto';
import {copyFile, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

/** Вычисляет SHA-256 содержимого для имени файла. Путь и исходное имя на результат не влияют. */
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

/** Миниатюра, фотография для просмотра или скан документа с увеличенным пределом разрешения. */
type IVariant = 'thumb' | 'large' | 'document';

/**
 * Создаёт обработчик изображений для одной сборки. Каждый вызов обработчика готовит миниатюру
 * и при необходимости фотографию или документ. Возвращаемые URL относятся к опубликованному сайту.
 *
 * @param output Существующая папка media новой сборки.
 * @param previous Папка media предыдущей сборки. При её отсутствии файлы создаются заново.
 * @returns Функция, принимающая путь к оригиналу и вариант размера и возвращающая адреса thumbnail и url.
 */
export function imageBuilder(output: string, previous: string) {
  const pending = new Map<string, Promise<void>>();

  /** Копирует готовый вариант из предыдущей сборки или преобразует оригинал в WebP. */
  async function save(name: string, bytes: Buffer, variant: IVariant) {
    const path = join(output, name);
    try {
      await copyFile(join(previous, name), path);
      return;
    } catch (e) {
      // Отсутствие файла означает, что вариант нужно создать. Ошибки доступа и записи передаём дальше.
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    const side = {thumb: 288, large: 2048, document: 4096}[variant];
    // Поворот по метаданным выполняем до обрезки. Для миниатюры допустима обрезка по центру,
    // а на снимке и скане сохраняем края и исходные пропорции без увеличения маленьких файлов.
    const webp = await sharp(bytes)
      .autoOrient()
      .resize(side, side, {fit: variant === 'thumb' ? 'cover' : 'inside', withoutEnlargement: true})
      .webp({quality: variant === 'thumb' ? 83 : 88})
      .toBuffer();
    await writeFile(path, webp);
  }
  return async (path: string, size: IVariant) => {
    const bytes = await readFile(path);
    const key = digest(bytes);
    async function variant(kind: IVariant) {
      const name = key + '-' + kind + '.webp';
      // Сохраняем Promise до первого await. Одновременные запросы одной фотографии ждут общую запись.
      if (!pending.has(name)) pending.set(name, save(name, bytes, kind));
      await pending.get(name);
      return '/archive/media/' + name;
    }
    const thumbnail = await variant('thumb');
    return {thumbnail, url: size === 'thumb' ? thumbnail : await variant(size)};
  };
}
