import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {IBranch, IPerson} from '../../utils/tree';
import type {ILibrary} from '../../utils/library';
import {layout, type IPoint} from '../../utils/layout';
import {Chart} from '../Chart/Chart';
import {Overview} from '../Overview/Overview';
import {ZoomControls} from '../ZoomControls/ZoomControls';
import {usePersonActions} from './KinshipPreview';
import './Viewport.scss';

const home = {x: 0, y: 0, k: 1};
type ICamera = typeof home;

interface IViewportProps {
  readonly tree: IBranch;
  readonly archive?: ILibrary; // *Архив для контекстного меню, доступный при закрытом диалоге.*
  readonly me?: IPerson;
  readonly id: string;
  readonly depth: number;
  readonly open: (p: IPerson) => void;
  readonly showReset: boolean; // *Открытая ветвь или фильтр отличаются от начального вида.*
  readonly reset: () => void;
}

export const Viewport: React.FC<IViewportProps> = ({tree, archive, me, id, depth, open, showReset, reset}) => {
  const [size, resize] = useState<{w: number; h: number}>({w: window.innerWidth, h: window.innerHeight - 155});
  const [view, set] = useState<ICamera>(home);
  const [dragging, drag] = useState<boolean>(false);
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, IPoint>());
  const moved = useRef(false);
  const start = useRef<IPoint>({x: 0, y: 0});
  const small = size.w <= 680;
  const scene = useMemo(() => layout(tree, id, depth, small), [tree, id, depth, small]);
  const {actions, popup, clear, closeMenu} = usePersonActions(scene, open, archive, me);
  const dense = scene.nodes.length >= 24;
  const fitX = (size.w - (small ? 8 : 42)) / scene.width;
  const fit = dense ? fitX : Math.min(fitX, (size.h - 14) / scene.height, small ? 1.19 : 1.36);

  const _chartHeight = (k: number) => (dense ? Math.min((size.h - 10) * k, depth * 180) : scene.height * fit * k);
  const scale = Math.max(0.015, fit) * view.k;

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      if (!width || !height) return;
      clear();
      resize({w: width, h: height});
      set(home);
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [clear]);

  const _limit = (v: ICamera): ICamera => {
    return {
      k: v.k,
      x: clamp(v.x, Math.max(0, (scene.width * v.k * fit - size.w) / 2 + 42)),
      y: clamp(v.y, Math.max(0, (_chartHeight(v.k) - size.h) / 2 + 42)),
    };
  };

  const _zoom = (factor: number, point?: IPoint): void => {
    const rect = box.current!.getBoundingClientRect();
    const x = point ? point.x - rect.left - rect.width / 2 : 0;
    const y = point ? point.y - rect.top - rect.height / 2 : 0;
    set(v => {
      const max = dense ? (290 * scene.width) / scene.pitch / size.w : 2.75 / fit;
      const k = Math.min(Math.max(3, max), Math.max(0.6, v.k * factor));
      return _limit({k, x: x + ((v.x - x) * k) / v.k, y: y + ((v.y - y) * _chartHeight(k)) / _chartHeight(v.k)});
    });
  };

  const _pan = (dx: number, dy: number): void => set(v => _limit({...v, x: v.x + dx, y: v.y + dy}));

  useEffect(() => {
    const element = box.current!;
    const _wheel = (e: WheelEvent): void => {
      e.preventDefault();
      closeMenu();
      _zoom(Math.exp(-clamp(e.deltaY, 120) * 0.002), {x: e.clientX, y: e.clientY});
    };
    element.addEventListener('wheel', _wheel, {passive: false});
    return () => element.removeEventListener('wheel', _wheel);
  }, [size.w, size.h, scene.width, scene.height, closeMenu]);

  const _release = (e: React.PointerEvent): void => {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size) drag(false);
  };

  return (
    <main>
      <div
        className={'view' + (dragging ? ' dragging' : '')}
        ref={box}
        role="region"
        aria-label={scene.filtered ? 'Дерево по фамилиям' : 'Дерево предков'}
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'ArrowLeft') _pan(60, 0); else if (e.key === 'ArrowRight') _pan(-60, 0);
          else if (e.key === 'ArrowUp') _pan(0, 60);
          else if (e.key === 'ArrowDown') _pan(0, -60);
          else if (e.key === '+' || e.key === '=') _zoom(1.2);
          else if (e.key === '-') _zoom(1 / 1.2);
          else if (e.key === '0') set(home);
          else return;
          closeMenu();
          e.preventDefault();
        }}
        onPointerDown={e => {
          if (e.button !== 0) return;
          const point = {x: e.clientX, y: e.clientY};
          if (!pointers.current.size) {
            start.current = point;
            moved.current = false;
          } else moved.current = true;
          pointers.current.set(e.pointerId, point);
          const target = (e.target as Element).closest('button, [role=button]') ?? e.currentTarget;
          target.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const list = pointers.current;
          const before = list.get(e.pointerId);
          if (!before) return;
          const pt = {x: e.clientX, y: e.clientY};
          if (!moved.current && distance(start.current, pt) < 5) return;
          moved.current = true;
          closeMenu();
          drag(true);
          list.set(e.pointerId, pt);
          const other = Array.from(list).find(([key]) => key !== e.pointerId)?.[1];
          if (other) {
            const prev = distance(before, other);
            if (prev > 3) _zoom(distance(pt, other) / prev, midpoint(before, other));
            _pan((pt.x - before.x) / 2, (pt.y - before.y) / 2);
          } else _pan(pt.x - before.x, pt.y - before.y);
        }}
        onPointerUp={_release}
        onPointerCancel={_release}
        onLostPointerCapture={_release}
        onClickCapture={e => {
          if (moved.current && e.detail) return e.stopPropagation();
          if (!popup) return;
          // Первым кликом по другому портрету закрываем меню или связь, не открывая анкету.
          e.stopPropagation();
          clear();
        }}
      >
        {dense ? (
          <Overview
            scene={scene}
            actions={actions}
            depth={depth}
            w={size.w}
            h={size.h}
            x={view.x}
            y={view.y}
            width={scene.width * fit * view.k}
            height={_chartHeight(view.k)}
            open={open}
          />
        ) : (
          <div
            className="sheet"
            style={
              {
                '--print-scale': Math.min(1000 / scene.width, 680 / scene.height, 1.4),
                transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + scale + ') translate(-50%,-50%)',
              } as React.CSSProperties
            }
          >
            <Chart scene={scene} scale={scale} open={open} actions={actions} />
          </div>
        )}
      </div>
      {popup}
      <ZoomControls showReset={showReset} reset={reset} zoom={_zoom} scale={view.k} fit={() => set(home)} />
    </main>
  );
};

const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
const midpoint = (a: IPoint, b: IPoint) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
const distance = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);
