import React, {useState, useRef, type TouchEvent} from 'react';
import {ChevronLeft, ChevronRight, Maximize2} from 'lucide-react';
import {fullName, type IProfile} from '../../utils/tree';
import './Slide.scss';

interface ISlideProps {
  readonly profile: IProfile;
  readonly index: number;
  readonly select: (index: number) => void;
  readonly enlarge?: (index: number) => void; // *Открывает снимок на весь экран. В полноэкранном режиме обработчик не нужен.*
}

export const Slide: React.FC<ISlideProps> = ({profile, index, select, enlarge}) => {
  const [failed, setFailed] = useState<string>('');
  const {photos, person} = profile;
  const current = photos[index];

  const touch = useRef<{x: number; y: number} | null>(null);

  const _step = (direction: number) => select((index + direction + photos.length) % photos.length);

  const _swipe = (e: TouchEvent): void => {
    const start = touch.current;
    touch.current = null;
    if (!start || e.touches.length || !e.changedTouches.length) return;
    const {clientX, clientY} = e.changedTouches[0];
    const dx = clientX - start.x;
    if (Math.abs(dx) > Math.max(40, Math.abs(clientY - start.y) * 1.5)) _step(dx < 0 ? 1 : -1);
  };
  const image = (
    <img
      key={current.url}
      src={current.url}
      draggable={false}
      alt={current.caption || fullName(person)}
      onError={() => setFailed(current.url)}
    />
  );

  return (
    <>
      <div
        className="slide"
        onTouchStart={e => {
          touch.current = e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null;
        }}
        onTouchEnd={_swipe}
        onTouchCancel={() => {
          touch.current = null;
        }}
      >
        {failed === current.url ? (
          <p>Фото не загрузилось</p>
        ) : enlarge ? (
          <button className="enlarge" aria-label="Увеличить фото" onClick={() => enlarge(index)}>
            {image}
            <Maximize2 size={17} />
          </button>
        ) : (
          image
        )}
        {photos.length > 1 && (
          <>
            <button className="icon prev" aria-label="Предыдущее фото" onClick={() => _step(-1)}><ChevronLeft /></button>
            <button className="icon next" aria-label="Следующее фото" onClick={() => _step(1)}><ChevronRight /></button>
          </>
        )}
      </div>
      <div className="caption" aria-live="polite">
        <span>{current.caption || fullName(person)}</span>
        <small>
          {index + 1} / {photos.length}
        </small>
      </div>
    </>
  );
};
