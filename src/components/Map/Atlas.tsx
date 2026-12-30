// @refresh reset
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Layers, Maximize, Minus, Plus} from 'lucide-react';
import L from 'leaflet';
import {getBasemap, type ICity} from '../../api/basemap';
import {clusterPlaces, countResidents, personCount, placeCount, type IMapPlace} from '../../utils/places';
import {Portrait} from '../Portrait/Portrait';
import 'leaflet/dist/leaflet.css';
import './Atlas.scss';

interface IAtlasProps {
  readonly points: IMapPlace[];
  readonly group?: IMapPlace[]; // *Места, выбранные нажатием на общую метку.*
  readonly expand: (group?: IMapPlace[]) => void;
  readonly current?: IMapPlace;
  readonly select: (id: string) => void;
}

export const Atlas: React.FC<IAtlasProps> = props => {
  const {points, current, group, expand} = props;

  const [view, setView] = useState<{map: L.Map; overlay: HTMLElement}>();
  const [cities, setCities] = useState<ICity[]>([]);
  const [error, setError] = useState<boolean>(false);
  const container = useRef<HTMLDivElement>(null);
  const map = view?.map;

  useLayoutEffect(() => {
    const element = container.current!;
    const atlas = L.map(element, {
      zoomControl: false, attributionControl: false, zoomAnimation: false, preferCanvas: true,
      minZoom: 1, maxZoom: 13, zoomSnap: 0.1, zoomDelta: 0.7,
      maxBounds: [[-85, -180], [85, 180]], maxBoundsViscosity: 0.85,
    });
    atlas.setView([60, 38], 5);
    // У меток свой контейнер событий, чтобы быстрые нажатия не срабатывали как двойной клик по карте.
    const overlay = L.DomUtil.create('div', 'atlas-overlay', element);
    L.DomEvent.disableClickPropagation(overlay);
    setView({map: atlas, overlay});
    return () => {
      L.DomEvent.off(overlay);
      overlay.remove();
      atlas.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    const controller = new AbortController();
    getBasemap(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      const detail = L.layerGroup();
      for (const feature of data.features) {
        const name = feature.properties?.layer;
        const target = name === 'urban' || name === 'roads' ? detail : map;
        L.geoJSON(feature, {interactive: false, style: styles[name]}).addTo(target);
      }
      const _detail = (): void => {
        if (map.getZoom() >= 7) detail.addTo(map);
        else detail.remove();
      };
      _detail();
      map.on('zoomend', _detail);
      setCities(data.cities);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [map]);

  useLayoutEffect(() => {
    if (!map) return;
    const _fit = (): void => {
      map.invalidateSize({pan: false});
      if (!current) return fitPlaces(map, group ?? points, !!group);
      const cluster = projectedClusters(map, points).find(item => item.places.includes(current));
      if (cluster && cluster.places.length > 1) fitPlaces(map, cluster.places, true);
      map.panInside([current.lat, current.lon], {paddingTopLeft: [60, 60], paddingBottomRight: [90, 60], animate: false});
    };
    _fit();
    const observer = new ResizeObserver(_fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, points, group, current]);

  const _reset = (): void => {
    expand();
    if (map) fitPlaces(map, points);
  };

  return (
    <div className="atlas">
      <div className="atlas-land" ref={container} role="region" aria-label="Карта семьи" />
      {view && createPortal(<MapOverlay {...props} map={view.map} cities={cities} />, view.overlay)}
      <div className="atlas-controls" role="group" aria-label="Масштаб карты">
        <button className="icon" aria-label="Увеличить" title="Увеличить" onClick={() => map?.zoomIn()}><Plus /></button>
        <button className="icon" aria-label="Уменьшить" title="Уменьшить" onClick={() => map?.zoomOut()}><Minus /></button>
        <button className="icon" aria-label="Показать все места" title="Показать все места" onClick={_reset}>
          <Maximize />
        </button>
      </div>
      <div className="atlas-credit">
        <a href="https://leafletjs.com/" target="_blank" rel="noreferrer">Leaflet</a>
        <span> · </span>
        <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>
        <span> · </span>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      </div>
      {error && <p className="atlas-error" role="alert">Фон карты не загрузился. Места доступны в списке.</p>}
    </div>
  );
};

const water = '#bddce0';
const styles: Record<string, L.PathOptions> = {
  roads: {color: '#d1bc8d', weight: 1.4, opacity: 0.75},
  urban: {fillColor: '#deceb3', fillOpacity: 0.8, stroke: false},
  land: {fillColor: '#f3f0e2', fillOpacity: 1, color: '#8bbfc2', weight: 1},
  borders: {color: '#b8af97', weight: 1.5, dashArray: '5 3', opacity: 0.9},
  provinces: {color: '#c4bca6', weight: 1, dashArray: '3 4', opacity: 0.85},
  rivers: {color: '#99cbd2', weight: 1.7, opacity: 0.95},
  streams: {color: '#a9d2d7', weight: 0.9, opacity: 0.9},
  lakes: {fillColor: water, fillOpacity: 1, color: '#9dcbd0', weight: 0.7},
};

function projectedClusters(map: L.Map, points: IMapPlace[]) {
  return clusterPlaces(points, p => map.latLngToContainerPoint([p.lat, p.lon]));
}

function clusterZoom(map: L.Map, points: IMapPlace[], bounds: L.LatLngBounds): number {
  // Оставляем видимыми ориентиры, только если все метки уже разделились.
  const zoom = Math.max(8.5, map.getBoundsZoom(bounds) - 1.7);
  const groups = clusterPlaces(points, p => map.project([p.lat, p.lon], zoom).round());
  return groups.length === points.length ? zoom : map.getMaxZoom();
}

function fitPlaces(map: L.Map, points: IMapPlace[], close = false): void {
  if (!points.length) return;
  const {x, y} = map.getSize();
  const padX = Math.min(95, Math.max(54, Math.round(x * 0.15)));
  const padY = Math.min(84, Math.round(y * (close ? 0.12 : 0.16)));
  const bounds = L.latLngBounds(points.map(p => [p.lat, p.lon]));
  const maxZoom = close ? clusterZoom(map, points, bounds) : 7.5;
  const fit = (right: number) => map.fitBounds(bounds, {
    animate: false, maxZoom, paddingTopLeft: [padX, padY], paddingBottomRight: [right, padY + 18],
  });
  fit(padX);
  // На узком экране резервируем место под кнопки только при пересечении с меткой.
  let right = padX;
  for (const cluster of projectedClusters(map, points)) {
    const margin = cluster.places.length > 1 ? 120 : 92;
    if (cluster.y < 172 && x - cluster.x < margin) right = Math.max(right, margin);
  }
  if (right > padX) fit(right);
}

interface IMapOverlayProps extends IAtlasProps {
  readonly map: L.Map;
  readonly cities: ICity[]; // *Подписи для ориентира на подложке Natural Earth.*
}

const MapOverlay: React.FC<IMapOverlayProps> = props => {
  const {map, points, cities, current, select, expand} = props;

  const [, setView] = useState<number>(0);
  const {x: width, y: height} = map.getSize();
  const zoom = map.getZoom();
  const groups = projectedClusters(map, points);
  const km = map.distance(map.containerPointToLatLng([0, height / 2]), map.containerPointToLatLng([85, height / 2])) / 1000;
  const scale = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1].find(n => n <= km) ?? 1;
  const scaleWidth = km > 0 ? 85 * scale / km : 0;
  const scaleBottom = width < scaleWidth + 256 ? 32 : 14;
  const boxes = groups.map(({x, y, places}) => ({x, y, w: places.length === 1 ? 42 : 100, h: 44}));
  boxes.push({x: width - 32, y: 80, w: 68, h: 150});
  // На узкой карте линейка поднимается выше ссылок на источники.
  boxes.push({x: 12 + scaleWidth / 2, y: height - scaleBottom - 9, w: scaleWidth + 20, h: 28});
  boxes.push({x: width - 120, y: height - 14, w: 240, h: 28});
  const labels = groups.map(({places, x, y}) => labelPosition(places, {x, y}, boxes, width, height));
  const names = new Set(points.map(point => point.name));

  useLayoutEffect(() => {
    const _render = (): void => setView(value => value + 1);
    map.on('move resize', _render);
    _render();
    return () => { map.off('move resize', _render); };
  }, [map]);

  return (
    <>
      <div aria-hidden="true">
        {cities.map(([name, lat, lon, rank], i) => {
          if (rank > zoom - 0.4 || names.has(name)) return null;
          const {x, y} = map.latLngToContainerPoint([lat, lon]);
          const box = {x, y, w: name.length * 7 + 22, h: 28};
          if (x < box.w / 2 || y < 10 || x > width - box.w / 2 || y > height - 12 || overlaps(box, boxes)) return null;
          boxes.push(box);
          return <span key={i} className="atlas-city" style={{left: x, top: y}}>{name}</span>;
        })}
      </div>
      {groups.map(({places, x, y}, index) => {
        const point = places[0];
        const together = places.length > 1;
        const selected = !!current && places.includes(current);
        const summary = places.slice(0, 4).map(p => p.name).join(', ') + (places.length > 4 ? '…' : '');
        const label = together ? 'Приблизить ' + placeCount(places.length) + ' — ' + summary : point.name + ', ' + personCount(point.residents.length);
        const title = together ? summary + ' · ' + personCount(countResidents(places)) : label;
        const caption = labels[index];
        return (
          <button
            key={places.map(p => p.id).join(':')} className={together ? 'atlas-cluster' : 'atlas-pin'}
            aria-label={label} title={title} aria-pressed={selected} style={{left: x, top: y}}
            onClick={() => together ? expand(places) : select(point.id)}
            onFocus={e => {
              if (e.currentTarget.matches(':focus-visible')) map.panInside([point.lat, point.lon], {padding: [65, 65], animate: false});
            }}
          >
            {together ? (
              <><Layers size={16} aria-hidden="true" />{places.length}</>
            ) : (
              <b>{point.residents.length === 1 ? <Portrait person={point.residents[0].person} /> : point.residents.length}</b>
            )}
            {caption && (
              <span className={'atlas-label ' + caption.side} style={{marginLeft: caption.offset}}>
                {places.map(p => <span key={p.id}>{p.name}</span>)}
              </span>
            )}
          </button>
        );
      })}
      {km > 0 && <span className="atlas-scale" style={{width: scaleWidth, bottom: scaleBottom}}>{scale} км</span>}
    </>
  );
};

type IBox = {x: number; y: number; w: number; h: number};

function overlaps(box: IBox, others: IBox[]): boolean {
  return others.some(b => Math.abs(b.x - box.x) * 2 < b.w + box.w && Math.abs(b.y - box.y) * 2 < b.h + box.h);
}

/** Сначала расставляем семейные подписи. Свободное место достаётся фоновым городам. */
function labelPosition(places: IMapPlace[], {x, y}: {x: number; y: number}, boxes: IBox[], width: number, height: number) {
  if (places.length > 2 || x < 0 || x > width || y < 0 || y > height) return;
  const w = Math.min(170, Math.max(...places.map(p => p.name.length)) * 8 + 14);
  const h = 20 * places.length + 2;
  const gap = places.length > 1 ? 53 : 24;
  const center = Math.max(w / 2, Math.min(x, width - w / 2));
  const candidates = [
    {side: 'below', x: center, y: y + h / 2 + 24},
    {side: 'above', x: center, y: y - h / 2 - 24},
    {side: 'right', x: x + w / 2 + gap, y},
    {side: 'left', x: x - w / 2 - gap, y},
  ];
  for (const candidate of candidates) {
    const rect = {...candidate, w, h};
    if (rect.x < w / 2 || rect.x > width - w / 2 || rect.y < h / 2 || rect.y > height - h / 2 || overlaps(rect, boxes)) continue;
    boxes.push(rect);
    return {side: rect.side, offset: rect.side === 'below' || rect.side === 'above' ? center - x : 0};
  }
}
