import type {KeyboardEvent} from 'react';
export const arrows = (e: KeyboardEvent, index: number, n: number, select: (index: number) => void): void => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  e.stopPropagation();
  select((index + (e.key === 'ArrowLeft' ? -1 : 1) + n) % n);
};
