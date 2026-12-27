import React from 'react';
import {ArrowRight, ChevronRight} from 'lucide-react';
import {fullName, type IPerson} from '../../utils/tree';
import {years} from '../../utils/date';
import {Portrait} from '../Portrait/Portrait';
import './Row.scss';

interface IRowProps {
  readonly p: IPerson;
  readonly onClick: () => void;
  readonly search?: boolean;
}

export const Row: React.FC<IRowProps> = ({p, onClick, search = false}) => {
  const dates = years(p);

  return (
    <button className="row" onClick={onClick}>
      <Portrait person={p} lazy />
      <span>
        {fullName(p)}
        {dates && <small>{dates}</small>}
      </span>
      {search ? <ArrowRight /> : <ChevronRight />}
    </button>
  );
};
