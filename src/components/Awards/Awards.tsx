import React, {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {ExternalLink, FileText, Medal} from 'lucide-react';
import type {IAward} from '../../utils/tree';
import {DocumentViewer} from '../Documents/Documents';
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
        <button type="button" aria-label={title} aria-haspopup="dialog" onClick={() => setOpened(true)}>
          <FileText size={17} aria-hidden="true" /> {documentLabel}
        </button>
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" aria-label={'Источник — ' + name}>
          Источник <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
      {opened && <DocumentViewer pages={documents} title={title} close={() => setOpened(false)} />}
    </div>
  );
};
