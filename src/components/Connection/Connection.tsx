import React from 'react';
import {familyStyle, type Link} from '../../layout';
import './Connection.scss';

interface IConnectionProps {
  readonly link: Link;
  readonly radius: number;
  readonly small: boolean; // *Используется ли компактная раскладка.*
}

export const Connection: React.FC<IConnectionProps> = ({link, radius, small}) => {
  const {a, b, child} = link;
  const x = child.x,
    y = a.y;
  const end = child.y - radius - (child.branch === 'root' ? 15 : 7);
  if (!b) {
    const start = y + (a.branch === 'root' ? (small ? 109 : 134) : (small ? 108 : 117));
    const mid = (start + end) / 2;
    const d = a.x === x ? 'M' + x + ' ' + start + 'V' + end
      : 'M' + a.x + ' ' + start + 'C' + a.x + ' ' + mid + ' ' + x + ' ' + mid + ' ' + x + ' ' + end;
    return <path style={familyStyle(child.hue)} d={d} />;
  }

  return (
    <g style={familyStyle(child.hue)}>
      <path d={'M' + (a.x + radius + 7) + ' ' + y + 'H' + (b.x - radius - 7) + ' M' + x + ' ' + y + 'V' + end} />
      <rect x={x - 4.5} y={y - 4.5} width={9} height={9} transform={'rotate(45 ' + x + ' ' + y + ')'} fill="var(--paper)" rx="1" />
    </g>
  );
};
