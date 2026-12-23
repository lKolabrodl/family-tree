import React, {useRef, useEffect} from 'react';
import {X} from 'lucide-react';
import type {Profile} from '../../tree';
import {Slide} from '../Slide/Slide';
import {arrows} from '../Album/arrows';
import './Lightbox.scss';

interface ILightboxProps {
  readonly profile: Profile;
  readonly index: number;
  readonly select: (index: number) => void;
  readonly close: () => void;
}

export const Lightbox: React.FC<ILightboxProps> = ({close, profile, index, select}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="lightbox"
      aria-label="Просмотр фотографий"
      onKeyDown={e => arrows(e, index, profile.photos.length, select)}
      onCancel={e => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <button className="icon dismiss" aria-label="Закрыть фото" onClick={close}><X /></button>
      <Slide profile={profile} index={index} select={select} />
    </dialog>
  );
};
