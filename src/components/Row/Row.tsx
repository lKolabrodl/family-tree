import React from 'react';
import {ArrowRight, ChevronRight} from 'lucide-react';
import {fullName, years, type Person} from '../../tree';
import {Portrait} from '../Portrait/Portrait';
import './Row.scss';

interface IRowProps {
  readonly p: Person;
  readonly onClick: () => void;
  readonly search?: boolean;
}

export const Row: React.FC<IRowProps> = ({p, onClick, search = false}) => {
  return (
    <button className="row" onClick={onClick}>
      <Portrait person={p} lazy />
      <span>
        {fullName(p)}
        {years(p) && <small>{years(p)}</small>}
      </span>
      {search ? <ArrowRight /> : <ChevronRight />}
    </button>
  );
};
