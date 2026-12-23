import React, {useState} from 'react';
import type {Person} from '../../tree';
import './Portrait.scss';

interface IPortraitProps {
  readonly person: Person;
  readonly lazy?: boolean;
}

export const Portrait: React.FC<IPortraitProps> = ({person, lazy = false}) => {
  const [failed, setFailed] = useState<string>();
  const photo = person.avatar;
  const initials = (person.firstName[0] + (person.lastName?.[0] || '')).toLocaleUpperCase('ru');

  return (
    <span className="portrait" aria-hidden="true">
      {photo && failed !== photo ? (
        <img src={photo} alt="" draggable={false} loading={lazy ? 'lazy' : 'eager'} onError={() => setFailed(photo)} />
      ) : (
        initials
      )}
    </span>
  );
};
