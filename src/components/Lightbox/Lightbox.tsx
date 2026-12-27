import React, {useRef, useEffect} from 'react';
import {X} from 'lucide-react';
import type {IProfile} from '../../utils/tree';
import {Slide} from '../Slide/Slide';
import {arrows} from '../Album/arrows';
import './Lightbox.scss';

interface ILightboxProps {
  readonly profile: IProfile;
  readonly index: number;
  readonly select: (index: number) => void;
  readonly close: () => void;
}

export const Lightbox: React.FC<ILightboxProps> = ({close, profile, index, select}) => (
  <LightboxFrame
    title="Просмотр фотографий"
    closeLabel="Закрыть фото"
    close={close}
    onKeyDown={e => arrows(e, index, profile.photos.length, select)}
  >
    <Slide profile={profile} index={index} select={select} />
  </LightboxFrame>
);

interface ILightboxFrameProps {
  readonly title: string;
  readonly closeLabel: string;
  readonly children: React.ReactNode;
  readonly close: () => void;
  readonly onKeyDown?: React.KeyboardEventHandler<HTMLDialogElement>;
}

export const LightboxFrame: React.FC<ILightboxFrameProps> = ({title, closeLabel, children, close, onKeyDown}) => {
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
      aria-label={title}
      onKeyDown={onKeyDown}
      onCancel={e => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <button className="icon dismiss" aria-label={closeLabel} onClick={close}><X /></button>
      {children}
    </dialog>
  );
};
