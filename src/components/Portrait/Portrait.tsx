import React, {useState} from 'react';
import {portraitSource} from '../../utils/avatars';
import {familyStyle} from '../../utils/layout';
import {surnameHue} from '../../utils/surnames';
import type {IPerson} from '../../utils/tree';
import './Portrait.scss';

interface IPortraitProps {
  readonly person: IPerson;
  readonly lazy?: boolean;
  readonly radius?: number; // *Радиус портрета в SVG-обзоре большого дерева.*
}

export const Portrait: React.FC<IPortraitProps> = ({person, lazy = false, radius: r}) => {
  const [failed, setFailed] = useState<string>();
  const {photo, src} = portraitSource(person, failed);
  const _onError = photo ? () => setFailed(photo) : undefined;

  if (r !== undefined) {
    return (
      <>
        <circle r={r} fill={photo ? 'var(--tint)' : 'var(--avatar-bg)'} stroke="var(--wire)" strokeWidth={1.3} />
        <image href={src} x={2 - r} y={2 - r} width={2 * r - 4} height={2 * r - 4} clipPath="circle(50%)" onError={_onError} />
      </>
    );
  }

  const style = !photo && person.surnameIndex !== undefined ? familyStyle(surnameHue(person.surnameIndex)) : undefined;
  return (
    <span className={photo ? 'portrait' : 'portrait illustrated'} style={style} aria-hidden="true">
      <img src={src} alt="" draggable={false} loading={lazy ? 'lazy' : 'eager'} onError={_onError} />
    </span>
  );
};
