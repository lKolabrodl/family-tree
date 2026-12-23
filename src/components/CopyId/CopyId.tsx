import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy} from 'lucide-react';
import './CopyId.scss';

interface ICopyIdProps {
  readonly id: string;
}

export const CopyId: React.FC<ICopyIdProps> = ({id}) => {
  const [copied, done] = useState<boolean>(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => done(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const _copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(id);
      done(true);
    } catch {
      if (ref.current) window.getSelection()?.selectAllChildren(ref.current);
    }
  };

  return (
    <button className="copy-id" onClick={_copy} aria-label="Скопировать ID" title="Скопировать ID для ссылки в JSON">
      {copied ? (
        <>
          <Check size={14} />
          ID скопирован
        </>
      ) : (
        <>
          <Copy size={14} />
          <span ref={ref}>{id}</span>
        </>
      )}
    </button>
  );
};
