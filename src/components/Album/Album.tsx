import React, {useEffect, useRef} from 'react';
import type {IProfile} from '../../utils/tree';
import {Slide} from '../Slide/Slide';
import {arrows} from './arrows';
import './Album.scss';

interface IAlbumProps {
  readonly profile: IProfile;
  readonly index: number;
  readonly select: (index: number) => void;
  readonly enlarge: (index: number) => void;
}

export const Album: React.FC<IAlbumProps> = ({profile, index, select, enlarge}) => {
  const active = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    active.current?.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }, [index]);

  return (
    <div className="album" onKeyDown={e => arrows(e, index, profile.photos.length, select)}>
      <Slide profile={profile} index={index} select={select} enlarge={enlarge} />
      {profile.photos.length > 1 && (
        <div className="strip">
          {profile.photos.map((item, i) => (
            <button
              key={item.thumbnail}
              onClick={() => select(i)}
              ref={i === index ? active : null}
              aria-pressed={i === index}
              aria-label={'Фото ' + (i + 1)}
            >
              <img loading="lazy" src={item.thumbnail} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
