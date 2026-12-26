import React from 'react';
import './AwardMark.scss';

interface IAwardMarkProps {
  readonly radius: number; // *Радиус портрета на экране с учётом масштаба.*
}

export const AwardMark: React.FC<IAwardMarkProps> = ({radius: r}) => {
  const dot = r < 20;
  const width = r * 0.68;
  return (
    <svg
      className="award-mark"
      aria-hidden="true"
      x={r * 0.36}
      y={r * 0.3}
      width={width}
      height={dot ? width : width * 1.2}
      viewBox={dot ? '0 0 36 36' : '0 0 40 48'}
    >
      {dot ? (
        <>
          <circle cx="18" cy="18" r="17" stroke="#fffdf8" strokeWidth="4" fill="#a76b14" />
          <circle cx="18" cy="18" r="9" fill="#ffd57b" />
        </>
      ) : (
        <>
          <path d="M3 1H37L34 16 28 21A16 16 0 1 1 12 21L6 16Z" stroke="#fffdf8" strokeLinejoin="round" strokeWidth="4" fill="#fffdf8" />
          <path d="M4 1H36L33 15 20 24 7 15Z" fill="#872e34" stroke="#662226" />
          <path d="M11 1H15L18 21 14 18ZM25 1H29L26 18 22 21Z" fill="#f3c565" />
          <circle cx="20" cy="31" r="15" fill="#bc8024" stroke="#784f13" strokeWidth="1.3" />
          <circle cx="20" cy="30" r="13.5" fill="#ffda79" />
          <circle cx="20" cy="30" r="11.5" stroke="#c28c2d" fill="#f5c357" />
          <path transform="translate(20 30) scale(1.13)" fill="#79460e" d="M0 -8 2.25 -2.72 7.61 -2.47 3.43 1.08 4.7 6.47 0 3.5 -4.7 6.47 -3.43 1.08 -7.61 -2.47 -2.25 -2.72Z" />
        </>
      )}
    </svg>
  );
};
