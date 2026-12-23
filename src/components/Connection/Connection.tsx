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
    const start = y + (small ? 101 : 111);
    return <path style={familyStyle(child.hue)} d={'M' + x + ' ' + start + 'V' + end} />;
  }

  return (
    <g style={familyStyle(child.hue)}>
      <path d={'M' + (a.x + radius + 7) + ' ' + y + 'H' + (b.x - radius - 7) + ' M' + x + ' ' + y + 'V' + end} />
      <rect x={x - 4.5} y={y - 4.5} width={9} height={9} transform={'rotate(45 ' + x + ' ' + y + ')'} fill="var(--paper)" rx="1" />
    </g>
  );
};
