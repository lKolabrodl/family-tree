import React from 'react';
import {familyStyle, type ICouple, type ILink, type INode} from '../../utils/layout';
import './Connection.scss';

type ISteps = ReadonlyMap<INode, number>;

interface IConnectionProps {
  readonly link: ILink;
  readonly radius: number;
  readonly small: boolean; // *Используется ли компактная раскладка.*
  readonly steps?: ISteps;
}

export const Connection: React.FC<IConnectionProps> = ({link, radius, small, steps}) => {
  const {a, b, child} = link;
  const x = child.x,
    y = a.y;
  const end = child.y - radius - (child.branch === 'root' ? 15 : 7);
  const fromA = onPath(steps, a, child);
  if (!b) {
    const d = curve(a.x, labelEnd(a, small), x, end);
    return <path style={familyStyle(child.hue)} data-path={fromA} d={d} />;
  }
  const left = a.x + radius + 7;
  const right = b.x - radius - 7;
  const fromB = onPath(steps, b, child);
  const partners = onPath(steps, a, b);
  const line = `M${left} ${y}H${right}`;
  const stem = `M${x} ${y}V${end}`;
  const active = partners || (fromA && fromB) ? line : fromA || fromB ? `M${fromA ? left : right} ${y}H${x}` : '';

  return (
    <g style={familyStyle(child.hue)}>
      <path data-path={steps ? false : undefined} d={line + ' ' + stem} />
      {active && <path className="path-overlay" data-path="true" d={active + (fromA || fromB ? stem : '')} />}
      <rect data-path={steps && !!active} x={x - 4.5} y={y - 4.5} width={9} height={9}
        transform={'rotate(45 ' + x + ' ' + y + ')'} fill="var(--paper)" rx="1" />
    </g>
  );
};

export type IProjection = {cx: number; cy: number; r: number; end: number};

interface ICoupleConnectionProps {
  readonly pair: ICouple; // *Родители и их общие дети, видимые после фильтрации.*
  readonly project: (node: INode) => IProjection; // *Положение портрета и нижняя граница подписи.*
  readonly overview?: boolean; // *В обзоре размеры линий зависят от масштаба.*
  readonly steps?: ISteps;
}

export const CoupleConnection: React.FC<ICoupleConnectionProps> = ({pair, project, overview, steps}) => {
  const {a, b, adjacent, children} = pair;
  const left = project(a);
  const right = project(b);
  const x = (left.cx + right.cx) / 2;
  const y = (left.cy + right.cy) / 2;
  const r = Math.min(left.r, right.r);
  const width = overview ? (r < 1 ? 0.35 : r < 2.5 ? 0.7 : 1.4) : undefined;
  const style = familyStyle(a.hue ?? b.hue);
  const line = partnerLine(left, right, adjacent, overview);
  const ends = children.map(child => {
    const p = project(child);
    const stop = p.cy - p.r - (overview ? 0 : child.branch === 'root' ? 15 : 7);
    return {child, cx: p.cx, stop, fromA: onPath(steps, a, child), fromB: onPath(steps, b, child)};
  });
  let fork = Math.max(left.end, right.end);
  let stem = '';
  if (ends.length) {
    if (adjacent) {
      stem = `M${x} ${y}V${fork}`;
    } else {
      // Между родителями есть другие люди. Соединяем линии ниже подписей.
      fork = (fork + Math.min(...ends.map(p => p.stop))) / 2;
      stem = curve(left.cx, left.end, x, fork) + curve(right.cx, right.end, x, fork);
    }
  }
  const size = overview ? Math.min(4, r / 6) : 6;
  const fromA = steps && ends.some(end => end.fromA);
  const fromB = steps && ends.some(end => end.fromB);
  const partners = onPath(steps, a, b);
  let active = partners ? line : '';
  if (fromA || fromB) {
    // У пары выделяем только ту половину развилки, по которой проходит цепочка.
    if (adjacent) {
      if (fromA && fromB) active = line;
      if (!active && overview) {
        const start = fromA ? left : right;
        active = `M${start.cx} ${start.cy}L${x} ${y}`;
      }
      if (!active) active = `M${fromA ? left.cx + left.r + 6 : right.cx - right.r - 6} ${y}H${x}`;
      active += stem;
    } else {
      if (fromA) active += curve(left.cx, left.end, x, fork);
      if (fromB) active += curve(right.cx, right.end, x, fork);
    }
  }

  return (
    <>
      <path data-path={steps ? false : undefined} style={style} stroke="var(--wire)" strokeWidth={width} d={line + stem} />
      {active && <path className="path-overlay" data-path="true" d={active} />}
      {stem && adjacent && size >= 2 && (
        <path data-path={steps && !!active} style={style} stroke="var(--wire)" strokeWidth={width} fill="var(--paper)"
          d={`M${x} ${y - size}l${size} ${size}l${-size} ${size}l${-size} ${-size}Z`} />
      )}
      {ends.map(({child, cx, stop, fromA, fromB}) => (
        <path key={child.key} data-path={fromA || fromB} style={familyStyle(child.hue)} stroke="var(--wire)" strokeWidth={width}
          d={curve(x, fork, cx, stop)} />
      ))}
    </>
  );
};

/** В цепочке могут встречаться оба человека, но через других родственников. */
export function onPath(steps: ISteps | undefined, a: INode, b: INode): boolean | undefined {
  if (!steps) return;
  const first = steps.get(a);
  const second = steps.get(b);
  return first !== undefined && second !== undefined && Math.abs(first - second) === 1;
}

export function labelEnd(node: INode, small: boolean) {
  return node.y + (node.branch === 'root' ? (small ? 109 : 134) : (small ? 108 : 117));
}

function partnerLine(left: IProjection, right: IProjection, adjacent: boolean, overview = false) {
  if (adjacent) {
    if (overview) return `M${left.cx} ${left.cy}L${right.cx} ${right.cy}`;
    return `M${left.cx + left.r + 6} ${left.cy}H${right.cx - right.r - 6}`;
  }
  const above = Math.min(left.cy - left.r, right.cy - right.r) - (overview ? 5 : 16);
  const start = overview ? left.cy : left.cy - left.r - 4;
  const end = overview ? right.cy : right.cy - right.r - 4;
  return `M${left.cx} ${start}V${above}H${right.cx}V${end}`;
}

export function curve(x: number, start: number, cx: number, stop: number) {
  const mid = (start + stop) / 2;
  return x === cx ? `M${x} ${start}V${stop}` : `M${x} ${start}C${x} ${mid} ${cx} ${mid} ${cx} ${stop}`;
}
