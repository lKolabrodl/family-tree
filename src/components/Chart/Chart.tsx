import React, {memo} from 'react';
import {fullName, shortName, years, type Person} from '../../tree';
import {familyStyle, type Scene} from '../../layout';
import {Portrait} from '../Portrait/Portrait';
import {Wreath} from '../Wreath/Wreath';
import {Connection} from '../Connection/Connection';
import './Chart.scss';

interface IChartProps {
  readonly scene: Scene;
  readonly open: (p: Person) => void;
}

export const Chart: React.FC<IChartProps> = memo<IChartProps>(({scene, open}) => {
  const {small, width, height, radius} = scene;

  return (
    <div className={'scene' + (small ? ' compact' : '')} style={{width, height}}>
      {scene.headings.map(h => (
        <div key={h.branch} className={'branch-title ' + h.branch} style={{left: h.x, width: Math.max(100, h.width - (small ? 20 : 55))}}>
          <span>{h.text}</span>
        </div>
      ))}
      {!scene.filtered && !scene.headings.length && <div className="end-note">Предки пока не указаны</div>}
      <svg className="connections" width={width} height={height} aria-hidden="true">
        {scene.couples.map(([a, b]) => (
          <path
            key={'pair:' + a.key + ':' + b.key}
            style={familyStyle(a.hue ?? b.hue)}
            d={b.x - a.x <= scene.pitch + 1
              ? 'M' + (a.x + radius + 6) + ' ' + a.y + 'H' + (b.x - radius - 6)
              : 'M' + a.x + ' ' + (a.y - radius - 4) + 'v-12H' + b.x + 'v12'}
          />
        ))}
        {scene.links.map(l => (
          <Connection key={l.a.key + ':' + l.child.key} link={l} radius={radius} small={small} />
        ))}
      </svg>
      {scene.nodes.map(({x, y, person: p, branch, key, hue}) => {
        const main = branch === 'root';
        const r = radius + (main ? 9 : 0);
        const lineWidth = small && !main ? scene.pitch - 7 : main ? Math.max(225, scene.pitch + 46) : scene.pitch - 25;
        return (
          <button
            key={key}
            type="button"
            className={'person ' + branch}
            data-focus={p.id === scene.focusId}
            style={{...familyStyle(hue), left: x, top: y - r, width: lineWidth}}
            aria-label={fullName(p) + ' ' + years(p)}
            title={fullName(p)}
            onClick={() => open(p)}
          >
            {main && <Wreath />}
            <span className="frame" style={{width: 2 * r, height: 2 * r}}><Portrait person={p} /></span>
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
            {years(p) && <span className="person-years">{years(p)}</span>}
          </button>
        );
      })}
    </div>
  );
});
