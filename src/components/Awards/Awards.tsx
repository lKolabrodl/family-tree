import React, {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, ExternalLink, Image, Medal, ZoomIn, ZoomOut} from 'lucide-react';
import type {IAward, IPicture} from '../../utils/tree';
import {arrows} from '../Album/arrows';
import {LightboxFrame} from '../Lightbox/Lightbox';
import './Awards.scss';

interface IAwardsProps {
  readonly awards: IAward[]; // *Награды в порядке, указанном в анкете.*
}

export const AwardBadges: React.FC<IAwardsProps> = ({awards}) => {
  const [active, setActive] = useState<number | null>(null);
  const [opened, setOpened] = useState<IAward | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const tooltip = useId();
  const tip = useRef<HTMLSpanElement>(null);

  const _show = (award: IAward, index: number): void => {
    if (!award.image) return setActive(index);
    setActive(null);
    setOpened(award);
  };

  useLayoutEffect(() => {
    const el = tip.current;
    const panel = el?.closest('.panel');
    if (!el || !panel) return;
    el.classList.toggle('below', el.getBoundingClientRect().top < panel.getBoundingClientRect().top);
  }, [active]);

  useEffect(() => {
    if (active === null) return;
    const _dismiss = (event: PointerEvent): void => {
      if (!row.current?.contains(event.target as Node)) setActive(null);
    };
    const _escape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setActive(null);
    };
    document.addEventListener('pointerdown', _dismiss);
    document.addEventListener('keydown', _escape);
    return () => {
      document.removeEventListener('pointerdown', _dismiss);
      document.removeEventListener('keydown', _escape);
    };
  }, [active]);

  return (
    <div className="award-badges" role="group" aria-label="Значки наград" ref={row}>
      {awards.map((award, i) => (
        <button
          key={i}
          type="button"
          aria-label={award.name}
          aria-describedby={active === i ? tooltip : undefined}
          aria-haspopup={award.image ? 'dialog' : undefined}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setActive(i); }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setActive(null); }}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setActive(i); }}
          onBlur={() => setActive(null)}
          onClick={() => _show(award, i)}
        >
          <AwardIcon award={award} />
          {active === i && <span id={tooltip} ref={tip} role="tooltip">{award.reason ?? award.hint ?? award.name}</span>}
        </button>
      ))}
      {opened && <AwardViewer award={opened} close={() => setOpened(null)} />}
    </div>
  );
};

export const AwardList: React.FC<IAwardsProps> = ({awards}) => (
  <>
    <ul className="award-list" aria-label="Награды">
      {awards.map((award, i) => (
        <li key={i}>
          <AwardImage award={award} />
          <div>
            <strong>{award.name}</strong>
            {award.date && <small>{award.date}</small>}
            {award.reason && <p>{award.reason}</p>}
          </div>
          {(award.documents?.[0] || award.link) && <AwardDocuments award={award} />}
        </li>
      ))}
    </ul>
    {awards.some(award => award.icon?.startsWith('/assets/awards/')) && (
      <a className="award-sources" href="/assets/awards/sources.html" target="_blank" rel="noreferrer">Источники изображений</a>
    )}
  </>
);

interface IAwardProps {
  readonly award: IAward; // *Награда с изображением из анкеты или каталога.*
}

const AwardIcon: React.FC<IAwardProps> = ({award}) => {
  if (award.icon) return <img className="award-icon" src={award.icon} alt="" />;
  return <Medal className="award-icon" aria-hidden="true" />;
};

const AwardImage: React.FC<IAwardProps> = ({award}) => {
  const [opened, setOpened] = useState<boolean>(false);
  if (!award.image && !award.icon) return <AwardIcon award={award} />;

  return (
    <>
      <button className="award-image" type="button" aria-label={'Рассмотреть — ' + award.name} aria-haspopup="dialog" onClick={() => setOpened(true)}>
        <AwardIcon award={award} />
      </button>
      {opened && <AwardViewer award={award} close={() => setOpened(false)} />}
    </>
  );
};

interface IAwardViewerProps extends IAwardProps {
  readonly close: () => void;
}

const AwardViewer: React.FC<IAwardViewerProps> = ({award, close}) => {
  const [src, setSrc] = useState<string | undefined>(award.image ?? award.icon);
  const title = award.name.replace(/[«»"“”]/g, '').replace(/\s+/g, ' ');
  const description = award.reason ?? (award.hint && !title.includes(award.hint) ? award.hint : undefined);
  const sample = src?.match(/^\/assets\/awards\/image\/([^/]+)\.[^.]+$/)?.[1];
  const _fallback = (): void => setSrc(src === award.icon ? undefined : award.icon);

  return (
    <LightboxFrame title={award.name} closeLabel="Закрыть награду" close={close}>
      {src ? (
        <img className={src === award.image ? 'award-large award-photo' : 'award-large'} src={src} alt={award.name} onError={_fallback} />
      ) : (
        <div role="alert">Не удалось загрузить изображение награды.</div>
      )}
      <div className="caption award-caption">
        {award.name}
        {description && description !== award.name && <span>{description}</span>}
        {sample && <a href={'/assets/awards/sources.html#' + sample} target="_blank" rel="noreferrer">Образец из каталога</a>}
      </div>
    </LightboxFrame>
  );
};

const AwardDocuments: React.FC<IAwardProps> = ({award}) => {
  const [opened, setOpened] = useState<boolean>(false);
  const {name, documents = [], documentLabel = 'Документ', link} = award;
  const title = documentLabel + ' — ' + name;

  return (
    <div className="award-documents">
      {documents.length > 0 && (
        <button type="button" aria-label={'Фото — ' + title} title={documentLabel} aria-haspopup="dialog" onClick={() => setOpened(true)}>
          <Image size={17} aria-hidden="true" /> Фото
        </button>
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" aria-label={'Источник — ' + name}>
          Источник <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
      {opened && <AwardPreview pages={documents} title={title} close={() => setOpened(false)} />}
    </div>
  );
};

interface IAwardPreviewProps {
  readonly pages: IPicture[];
  readonly title: string;
  readonly close: () => void;
}

const AwardPreview: React.FC<IAwardPreviewProps> = ({pages, title, close}) => {
  const [index, setIndex] = useState<number>(0);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const scan = useRef<HTMLDivElement>(null);
  const picture = pages[index];
  const count = pages.length;
  const zoomLabel = zoomed ? 'Уменьшить' : 'Увеличить';

  const _select = (page: number): void => {
    setFailed(false);
    setIndex(page);
  };
  const _navigate = (e: React.KeyboardEvent): void => {
    if (count > 1 && e.target !== scan.current) arrows(e, index, count, _select);
  };

  return (
    <LightboxFrame title={title} closeLabel="Закрыть документ" close={close} onKeyDown={_navigate}>
      {count > 1 && (
        <div className="award-pages" role="group" aria-label="Страницы документа">
          <button type="button" className="icon" aria-label="Предыдущая страница" onClick={() => _select((index + count - 1) % count)}><ChevronLeft /></button>
          <span aria-live="polite">{index + 1} / {count}</span>
          <button type="button" className="icon" aria-label="Следующая страница" onClick={() => _select((index + 1) % count)}><ChevronRight /></button>
        </div>
      )}
      {failed ? (
        <div role="alert">Не удалось загрузить страницу документа.</div>
      ) : (
        <>
          <button type="button" className="award-zoom" aria-label={zoomLabel} onClick={() => setZoomed(!zoomed)}>
            {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
            <span>{zoomLabel}</span>
          </button>
          <div className="award-scan" ref={scan} key={index} tabIndex={zoomed ? 0 : undefined}>
            <img className={zoomed ? 'zoomed' : undefined} src={picture.url} alt={picture.caption || title} onError={() => setFailed(true)} />
          </div>
        </>
      )}
      <div className="caption">{picture.caption || title}</div>
    </LightboxFrame>
  );
};
