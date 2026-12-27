import type {FeatureCollection} from 'geojson';
import {get} from './load';
import geographyUrl from '../../assets/map/natural-earth.geojson?url';

export type ICity = [name: string, lat: number, lon: number, rank: number];
type IBasemap = FeatureCollection & {cities: ICity[]};

/** Загружает географические слои и подписи городов при открытии карты. */
export function getBasemap(signal: AbortSignal): Promise<IBasemap> {
  return get<IBasemap>(geographyUrl, signal);
}
