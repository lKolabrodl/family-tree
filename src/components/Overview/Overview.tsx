import React, {useMemo} from 'react';
import {shortName, treeLabel, type IPerson} from '../../utils/tree';
import {years} from '../../utils/date';
import {familyStyle, type IScene} from '../../utils/layout';
import {AwardMark} from '../AwardMark/AwardMark';
import {Portrait} from '../Portrait/Portrait';
import {CoupleConnection, curve, onPath, type IProjection} from '../Connection/Connection';
import type {IPersonActions} from '../Viewport/KinshipPreview';
import './Overview.scss';

interface IOverviewProps {
  readonly scene: IScene;
  readonly depth: number;
  readonly w: number; // *Ширина видимой области в пикселях.*
  readonly h: number; // *Высота видимой области в пикселях.*
  readonly width: number; // *Ширина всего дерева с учётом масштаба.*
  readonly height: number; // *Высота всего дерева с учётом масштаба.*
  readonly x: number;
  readonly y: number;
  readonly open: (p: IPerson) => void;
  readonly actions?: IPersonActions;
}

export const Overview: React.FC<IOverviewProps> = ({scene, depth, w, h, width, height, x, y, open, actions}) => {
  const all = useMemo(() => positions(scene), [scene]);

  const _edge = (level: number) => height * Math.pow(level / depth, depth >= 8 ? 1.35 : 1);
  const projected = new Map<string, IProjection>();
  const labels = [];
  const wires = [];
  for (const {node, center, gap} of all) {
    const {branch, key, person: p} = node;
    const level = node.row;
    const row = _edge(level + 1) - _edge(level);
    const slot = gap * width;
    const label = slot >= 100 && row >= 52;
    const dates = label && row >= 101 && years(p);
    const textHeight = label ? (dates ? 40 : 22) : 0;
    const cx = w / 2 + x + width * center;
    const cy = (h - height) / 2 + y + _edge(level) + (row - textHeight) / 2;
    const r = Math.max(0.37, Math.min(slot * 0.32, (row - textHeight) * 0.33, branch === 'root' ? 45 : 37));
    projected.set(key, {cx, cy, r, end: cy + r + textHeight});
    if (cx < -130 || cx > w + 130 || cy < -100 || cy > h + 100) continue;
    const name = shortName(p);
    const text = label ? (slot >= name.length * 8.6 + 12 ? name : p.firstName) : '';
    const size = Math.min(17, row * 0.19, slot / (text.length * 0.63 + 1));
    const title = treeLabel(p);
    labels.push(
      <g
        key={key}
        className="mark"
        {...actions?.personProps(node)}
        style={familyStyle(node.hue)}
        transform={'translate(' + cx + ' ' + cy + ')'}
        role="button"
        aria-label={title}
        tabIndex={r >= 9 ? 0 : -1}
        onClick={() => open(p)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open(p);
          }
        }}
      >
        {actions?.target !== node && <title>{title}</title>}
        {r < 9 ? <circle r={r} fill="var(--accent)" /> : <Portrait person={p} radius={r} />}
        {label && (
          <text y={r + size + 2} fontSize={size} fill="var(--ink)">{text}</text>
        )}
        {dates && (
          <text className="lifespan" y={r + 34} fontSize={12} fill="var(--dim)">{dates}</text>
        )}
        <circle className="hit" r={Math.max(r, Math.min(14, slot / 2))} fill="transparent" />
        {!!p.awardCount && <AwardMark radius={r} />}
      </g>,
    );
  }
  for (const {a, b, child} of scene.links) {
    const bottom = projected.get(child.key)!;
    if (b && onPath(actions?.steps, a, b)) {
      const left = projected.get(a.key)!;
      const right = projected.get(b.key)!;
      wires.push(
        <path key={'partners:' + child.key} className="path-overlay" data-path="true" d={`M${left.cx} ${left.cy}L${right.cx} ${right.cy}`} />,
      );
    }
    for (const parent of [a, b]) {
      if (!parent) continue;
      const top = projected.get(parent.key)!;
      if (top.end > h || bottom.cy < 0 || Math.min(top.cx, bottom.cx) > w || Math.max(top.cx, bottom.cx) < 0) continue;
      wires.push(
        <path
          key={parent.key + ':' + child.key}
          data-path={onPath(actions?.steps, parent, child)}
          style={familyStyle(child.hue)}
          stroke="var(--wire)"
          strokeWidth={top.r < 1 ? 0.35 : top.r < 2.5 ? 0.7 : 1.4}
          d={curve(top.cx, top.end, bottom.cx, bottom.cy - bottom.r)}
        />,
      );
    }
  }

  for (const pair of scene.couples) {
    wires.push(
      <CoupleConnection
        key={'pair:' + pair.a.key + ':' + pair.b.key} pair={pair} project={node => projected.get(node.key)!} steps={actions?.steps} overview
      />,
    );
  }
  return (
    <svg
      className="overview"
      width="100%"
      height="100%"
      viewBox={'0 0 ' + w + ' ' + h}
      aria-label={(scene.filtered ? 'Дерево по фамилиям, ' : 'Дерево предков, ') + scene.nodes.length + ' человек'}
    >
      <g fill="none" strokeLinecap="round" pointerEvents="none">{wires}</g>
      {labels}
    </svg>
  );
};

// In a deep pedigree each generation has roughly twice as many positions as
// the previous one. Measure actual neighbours, including any incomplete branches.
function positions(scene: IScene) {
  const rows = new Map<number, typeof scene.nodes>();
  for (const node of scene.nodes) {
    const row = node.row;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row)!.push(node);
  }
  return [...rows.values()].flatMap(row =>
    row.sort((a, b) => a.x - b.x).map((node, i) => {
      const gap = Math.min(node.x - (row[i - 1]?.x ?? -node.x), (row[i + 1]?.x ?? 2 * scene.width - node.x) - node.x);
      return {node, center: node.x / scene.width - 0.5, gap: gap / scene.width};
    }),
  );
}
