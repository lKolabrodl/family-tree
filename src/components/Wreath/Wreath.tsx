import React from 'react';
import './Wreath.scss';

export const Wreath: React.FC = () => {
  return (
    <svg className="wreath" viewBox="-115 -70 230 140" fill="none" aria-hidden="true">
      {[1, -1].map(dir => (
        <g key={dir} transform={'scale(' + dir + ' 1)'}>
          <path d="M31 59 Q95 45 92 -24" stroke="currentColor" strokeWidth="1.4" />
          {[
            [46, 54, 20],
            [61, 45, 3],
            [74, 33, -12],
            [84, 18, -26],
            [90, 1, -43],
            [92, -19, -73],
            [57, 48, -91],
            [72, 36, -104],
            [83, 20, -116],
            [89, 3, -115],
            [92, -12, -120],
          ].map(([x, y, a]) => (
            <path
              key={x + ',' + y}
              transform={'translate(' + x + ' ' + y + ') rotate(' + a + ')'}
              d="M0 0Q5 -10 23 -4Q13 5 0 0Z"
              fill="currentColor"
            />
          ))}
        </g>
      ))}
    </svg>
  );
};
