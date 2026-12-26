import React from 'react';
import {Maximize, Minus, Plus, Undo2} from 'lucide-react';
import './ZoomControls.scss';

interface IZoomControlsProps {
  readonly showReset: boolean;
  readonly reset: () => void; // *Восстанавливает начальное дерево и выбор фамилий.*
  readonly zoom: (factor: number) => void;
  readonly scale: number;
  readonly fit: () => void; // *Возвращает всё дерево в видимую область.*
}

export const ZoomControls: React.FC<IZoomControlsProps> = ({showReset, reset, zoom, scale, fit}) => {
  return (
    <footer>
      {showReset && (
        <button className="back" onClick={reset}><Undo2 size={17} />К началу</button>
      )}
      <div className="zoom" role="group" aria-label="Масштаб">
        <button className="icon" title="Уменьшить" aria-label="Уменьшить" onClick={() => zoom(1 / 1.25)}><Minus /></button>
        <output>{Math.round(scale * 100)}%</output>
        <button className="icon" title="Увеличить" aria-label="Увеличить" onClick={() => zoom(1.25)}><Plus /></button>
        <i />
        <button className="icon" title="Показать целиком" aria-label="Показать целиком" onClick={fit}><Maximize /></button>
      </div>
    </footer>
  );
};
