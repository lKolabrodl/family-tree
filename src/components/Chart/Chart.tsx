import React, {memo} from 'react';
import {fullName, shortName, treeLabel, type IPerson} from '../../utils/tree';
import {years} from '../../utils/date';
import {familyStyle, type INode, type IScene} from '../../utils/layout';
import {AwardMark} from '../AwardMark/AwardMark';
import {Portrait} from '../Portrait/Portrait';
import {Wreath} from '../Wreath/Wreath';
import {Connection, CoupleConnection, labelEnd} from '../Connection/Connection';
import type {IPersonActions} from '../Viewport/KinshipPreview';
import './Chart.scss';

interface IChartProps {
  readonly scene: IScene;
  readonly scale: number;
  readonly actions?: IPersonActions;
  readonly open: (p: IPerson) => void;
}

export const Chart: React.FC<IChartProps> = memo<IChartProps>(({scene, scale, open, actions}) => {
  const {small, width, height, radius} = scene;
  const _project = (node: INode) => ({cx: node.x, cy: node.y, r: radius, end: labelEnd(node, small)});

  return (
    <div className={'scene' + (small ? ' compact' : '')} style={{width, height}}>
      {scene.headings.map(h => (
        <div key={h.branch} className={'branch-title ' + h.branch} style={{left: h.x, width: Math.max(100, h.width - (small ? 20 : 55))}}>
          <span>{h.text}</span>
        </div>
      ))}
      {!scene.filtered && !scene.headings.length && <div className="end-note">Предки пока не указаны</div>}
      <svg className="connections" width={width} height={height} aria-hidden="true">
        {scene.couples.map(pair => (
          <CoupleConnection key={'pair:' + pair.a.key + ':' + pair.b.key} pair={pair} project={_project} steps={actions?.steps} />
        ))}
        {scene.links.map(l => (
          <Connection key={l.a.key + ':' + l.child.key} link={l} radius={radius} small={small} steps={actions?.steps} />
        ))}
      </svg>
      {scene.nodes.map(node => {
        const {x, y, person: p, branch, key, hue} = node;
        const main = branch === 'root';
        const r = radius + (main ? 9 : 0);
        const title = treeLabel(p);
        const dates = years(p);
        const lineWidth = small && !main ? scene.pitch - 7 : main ? Math.max(225, scene.pitch + 46) : scene.pitch - 25;
        return (
          <button
            key={key}
            type="button"
            className={'person ' + branch}
            data-focus={p.id === scene.focusId}
            {...actions?.personProps(node)}
            style={{...familyStyle(hue), left: x, top: y - r, width: lineWidth}}
            aria-label={title}
            title={actions?.target === node ? undefined : p.awardCount ? title : fullName(p)}
            onClick={() => open(p)}
          >
            {main && <Wreath />}
            <span className="frame" style={{width: 2 * r, height: 2 * r}}>
              <Portrait person={p} />
              {!!p.awardCount && <AwardMark radius={r * scale} />}
            </span>
            <span className="person-name">
              {small && !main ? (
                <>
                  <span>{p.firstName}</span>
                  <span>{p.lastName}</span>
                </>
              ) : (
                shortName(p)
              )}
            </span>
            {dates && <span className="person-years">{dates}</span>}
          </button>
        );
      })}
    </div>
  );
});
