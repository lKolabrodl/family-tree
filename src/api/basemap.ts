import type {FeatureCollection} from 'geojson';
import {get} from './load';
import geographyUrl from '../../assets/map/natural-earth.geojson?url';
import miassUrl from '../../assets/map/miass.geojson?url';

export type ICity = [name: string, lat: number, lon: number, rank: number];
type IBasemap = FeatureCollection & {cities: ICity[]};

/** Загружает географические слои и подписи городов при открытии карты. */
export async function getBasemap(signal: AbortSignal): Promise<IBasemap> {
  // Если дополнительный слой недоступен, основная карта по-прежнему работает.
  const [base, water] = await Promise.all([
    get<IBasemap>(geographyUrl, signal),
    get<FeatureCollection>(miassUrl, signal).catch(() => undefined),
  ]);
  return water ? {...base, features: [...base.features, ...water.features]} : base;
}
