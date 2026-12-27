import React, {useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Search, ZoomIn, ZoomOut} from 'lucide-react';
import type {IPicture} from '../../utils/tree';
import {arrows} from '../Album/arrows';
import {LightboxFrame} from '../Lightbox/Lightbox';
import './Documents.scss';

interface IDocumentsProps {
  readonly pages: IPicture[]; // *Сканы в порядке, заданном в анкете.*
}

export const Documents: React.FC<IDocumentsProps> = ({pages}) => {
  const [query, setQuery] = useState<string>('');
  const [opened, setOpened] = useState<number | null>(null);
  const term = normalize(query.trim());
  const results = term ? pages.filter(page => normalize((page.caption ?? '') + ' ' + page.file).includes(term)) : pages;

  return (
    <>
      {pages.length >= 10 && (
        <label className="field">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Поиск по документам" placeholder="Название, подпись или год" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      )}
      {!results.length && <p className="not-found" role="status">Документы не найдены.</p>}
      <ul className="document-list" aria-label="Документы">
        {results.map((page, i) => (
          <li key={page.file}>
            <button type="button" aria-haspopup="dialog" onClick={() => setOpened(i)}>
              <img src={page.thumbnail} loading="lazy" alt="" />
              <span>{page.caption || page.file}</span>
              <ZoomIn size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {opened !== null && <DocumentViewer pages={results} initialIndex={opened} close={() => setOpened(null)} />}
    </>
  );
};

const normalize = (text: string): string => text.toLowerCase().replaceAll('ё', 'е');

interface IDocumentViewerProps {
  readonly pages: IPicture[];
  readonly title?: string;
  readonly initialIndex?: number; // *Страница, выбранная в списке или в истории.*
  readonly close: () => void;
}

export const DocumentViewer: React.FC<IDocumentViewerProps> = ({pages, title, initialIndex = 0, close}) => {
  const [index, setIndex] = useState<number>(initialIndex);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const scan = useRef<HTMLDivElement>(null);
  const picture = pages[index];
  const count = pages.length;
  const caption = picture.caption || title || picture.file;
  const zoomLabel = zoomed ? 'Уменьшить' : 'Увеличить';

  const _select = (page: number): void => {
    setFailed(false);
    setIndex(page);
  };
  const _navigate = (e: React.KeyboardEvent): void => {
    if (count > 1 && e.target !== scan.current) arrows(e, index, count, _select);
  };

  return (
    <LightboxFrame title={title ?? 'Документы'} closeLabel="Закрыть документ" close={close} onKeyDown={_navigate}>
      {count > 1 && (
        <div className="document-pages" role="group" aria-label="Страницы документа">
          <button type="button" className="icon" aria-label="Предыдущая страница" onClick={() => _select((index + count - 1) % count)}><ChevronLeft /></button>
          <span aria-live="polite">{index + 1} / {count}</span>
          <button type="button" className="icon" aria-label="Следующая страница" onClick={() => _select((index + 1) % count)}><ChevronRight /></button>
        </div>
      )}
      {failed ? (
        <div role="alert">Не удалось загрузить страницу документа.</div>
      ) : (
        <>
          <button type="button" className="document-zoom" aria-label={zoomLabel} onClick={() => setZoomed(!zoomed)}>
            {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
            <span>{zoomLabel}</span>
          </button>
          <div className="document-scan" ref={scan} key={index} tabIndex={zoomed ? 0 : undefined}>
            <img className={zoomed ? 'zoomed' : undefined} src={picture.url} alt={caption} onError={() => setFailed(true)} />
          </div>
        </>
      )}
      <div className="caption" aria-live="polite">{caption}</div>
    </LightboxFrame>
  );
};
