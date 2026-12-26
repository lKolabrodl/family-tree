import React, {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {Medal} from 'lucide-react';
import type {Award} from '../../tree';
import './Awards.scss';

interface IAwardsProps {
  readonly awards: Award[]; // *Награды в порядке, указанном в анкете.*
}

export const AwardBadges: React.FC<IAwardsProps> = ({awards}) => {
  const [active, setActive] = useState<number | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const tooltip = useId();
  const tip = useRef<HTMLSpanElement>(null);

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
          onPointerEnter={e => { if (e.pointerType === 'mouse') setActive(i); }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setActive(null); }}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setActive(i); }}
          onBlur={() => setActive(null)}
          onClick={() => setActive(i)}
        >
          <AwardIcon award={award} />
          {active === i && <span id={tooltip} ref={tip} role="tooltip">{award.reason ?? award.hint ?? award.name}</span>}
        </button>
      ))}
    </div>
  );
};

export const AwardList: React.FC<IAwardsProps> = ({awards}) => (
  <>
    <ul className="award-list" aria-label="Награды">
      {awards.map((award, i) => (
        <li key={i}>
          <AwardIcon award={award} />
          <div>
            <strong>{award.name}</strong>
            {award.date && <small>{award.date}</small>}
            {award.reason && <p>{award.reason}</p>}
          </div>
        </li>
      ))}
    </ul>
    {awards.some(award => award.icon?.startsWith('/assets/awards/')) && (
      <a className="award-sources" href="/assets/awards/sources.html" target="_blank" rel="noreferrer">Источники изображений</a>
    )}
  </>
);

interface IAwardIconProps {
  readonly award: Award; // *Награда с изображением из анкеты или каталога.*
}

const AwardIcon: React.FC<IAwardIconProps> = ({award}) => {
  if (award.icon) return <img className="award-icon" src={award.icon} alt="" />;
  return <Medal className="award-icon" aria-hidden="true" />;
};
