import React, {useState, useEffect, useRef} from 'react';
import {X} from 'lucide-react';
import type {Library} from '../../library';
import type {Person} from '../../tree';
import {Card} from '../Card/Card';
import {Finder} from '../Finder/Finder';
import './Dialog.scss';

interface IDialogProps {
  readonly archive: Library;
  readonly state: 'search' | Person;
  readonly choose: (id: string) => void;
  readonly close: () => void;
}

export const Dialog: React.FC<IDialogProps> = ({archive, state, choose, close}) => {
  const [current, setCurrent] = useState<'search' | Person>(state);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector('input')?.focus();
    return () => d.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={close}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="panel" key={current === 'search' ? 'search-panel' : current.id}>
        <button className="dismiss icon" aria-label="Закрыть" onClick={close}><X /></button>
        {current === 'search' ? (
          <Finder archive={archive} choose={choose} />
        ) : (
          <Card key={current.id} archive={archive} p={current} choose={choose} follow={setCurrent} />
        )}
      </div>
    </dialog>
  );
};
