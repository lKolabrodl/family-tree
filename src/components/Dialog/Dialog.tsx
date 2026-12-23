import React, {useEffect, useRef} from 'react';
import {X} from 'lucide-react';
import './Dialog.scss';

interface IDialogProps {
  readonly children: React.ReactNode;
  readonly close: () => void;
}

export const Dialog: React.FC<IDialogProps> = ({children, close}) => {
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
      <div className="panel">
        <button className="dismiss icon" aria-label="Закрыть" onClick={close}><X /></button>
        {children}
      </div>
    </dialog>
  );
};
