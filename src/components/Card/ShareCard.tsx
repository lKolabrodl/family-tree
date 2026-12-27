import React, {useEffect, useState} from 'react';
import {Check, Share2} from 'lucide-react';
import {fullName, type IPerson} from '../../utils/tree';

interface IShareCardProps {
  readonly p: IPerson;
}

export const ShareCard: React.FC<IShareCardProps> = ({p}) => {
  const [feedback, setFeedback] = useState<'copied' | 'manual' | null>(null);
  const url = new URL('?card=' + encodeURIComponent(p.id), location.href).href;
  const copied = feedback === 'copied';
  const label = copied ? 'Ссылка скопирована' : 'Поделиться карточкой';

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setFeedback(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const _share = async (): Promise<void> => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({title: fullName(p), url});
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setFeedback('copied');
    } catch {
      setFeedback('manual');
    }
  };

  return (
    <>
      <button className="share-card" aria-label={label} title={label} aria-live="polite" onClick={_share}>
        {copied ? <Check size={18} /> : <Share2 size={18} />}
        <span>{copied ? 'Скопировано' : 'Поделиться'}</span>
      </button>
      {feedback === 'manual' && (
        <label className="card-link">
          Скопируйте ссылку на карточку
          <input readOnly autoFocus value={url} onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} />
        </label>
      )}
    </>
  );
};
