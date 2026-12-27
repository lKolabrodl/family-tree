import React, {useMemo, useState} from 'react';
import {ChevronDown, GitFork, UserRoundCheck} from 'lucide-react';
import type {ILibrary} from '../../utils/library';
import {stepLabel} from '../../utils/kinship';
import {fullName, shortName, type IPerson} from '../../utils/tree';
import {Portrait} from '../Portrait/Portrait';
import './Relationship.scss';

interface IRelationshipProps {
  readonly p: IPerson;
  readonly me?: IPerson;
  readonly archive: ILibrary;
  readonly markSelf: () => void;
  readonly findSelf: () => void;
}

export const Relationship: React.FC<IRelationshipProps> = ({p, me, archive, markSelf, findSelf}) => {
  const [expanded, setExpanded] = useState<boolean>(false);
  const relation = useMemo(() => me && archive.relation(me.id, p.id), [archive, me, p]);

  if (!me) {
    return (
      <div className="identity-actions">
        <button onClick={markSelf}><UserRoundCheck size={17} />Это я</button>
        <button onClick={findSelf}><GitFork size={17} />Кем мне приходится?</button>
      </div>
    );
  }

  const self = me.id === p.id;
  return (
    <div className="kinship">
      <div className="kinship-summary">
        <div aria-live="polite">
          <strong>{relation?.title ?? 'Связь пока не найдена'}</strong>
          {relation?.side && <small>{relation.side}</small>}
        </div>
        {self ? (
          <button onClick={findSelf}>Изменить</button>
        ) : relation && (
          <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Скрыть связь' : 'Показать связь'}<ChevronDown size={16} />
          </button>
        )}
      </div>
      {expanded && relation && <KinshipPath path={relation.path} />}
      {!self && (
        <div className="kinship-identity">
          <span>Вы — {shortName(me)}</span>
          <button onClick={findSelf}>Изменить</button>
        </div>
      )}
    </div>
  );
};

interface IKinshipPathProps {
  readonly path: IPerson[];
  readonly personal?: boolean; // *Начинается ли цепочка с человека, отмеченного кнопкой «Это я».*
}

export const KinshipPath: React.FC<IKinshipPathProps> = ({path, personal = true}) => (
  <ol aria-label="Цепочка родства">
    {path.map((person, i) => (
      <li key={person.id}>
        <Portrait person={person} lazy />
        <span>
          <small>{stepLabel(path, i, personal)}</small>
          {fullName(person)}
        </span>
      </li>
    ))}
  </ol>
);
