// Web Explore map (mapbox-gl): basemap + route line overlays, start pins, a Home
// marker, a search-radius circle, and click-to-set-center. Selecting a route (card
// hover or pin click) highlights its line. Native uses the static fallback.
import 'mapbox-gl/dist/mapbox-gl.css';

import mapboxgl from 'mapbox-gl';
import { useEffect, useRef } from 'react';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import type { ExploreMapProps } from '@/components/explore-map';
import type { ExploreRoute } from '@/lib/explore';
import type { LngLat } from '@/lib/types';

export type { ExploreMapProps } from '@/components/explore-map';

const ROUTES_SRC = 'explore-routes';
const RADIUS_SRC = 'explore-radius';

function routeCoords(r: ExploreRoute): [number, number][] {
  return (r.geometry?.coordinates ?? []).map((c: any) =>
    Array.isArray(c) ? [c[0], c[1]] : [c.lng, c.lat],
  );
}

function routesFC(routes: ExploreRoute[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: routes
      .map((r) => ({
        type: 'Feature' as const,
        properties: { id: r.id },
        geometry: { type: 'LineString' as const, coordinates: routeCoords(r) },
      }))
      .filter((f) => f.geometry.coordinates.length > 1),
  };
}

// A 64-point polygon approximating a circle of `radiusMi` around `center`.
function radiusFC(center: LngLat, radiusMi: number): GeoJSON.FeatureCollection {
  const km = radiusMi * 1.60934;
  const pts: [number, number][] = [];
  const latR = km / 110.574;
  const lngR = km / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([center.lng + lngR * Math.cos(a), center.lat + latR * Math.sin(a)]);
  }
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } }],
  };
}

export function ExploreMap({ center, radiusMi, routes, selectedId, onSelect, onMapClick }: ExploreMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const homeRef = useRef<mapboxgl.Marker | null>(null);
  const pinsRef = useRef<mapboxgl.Marker[]>([]);
  const loadedRef = useRef(false);
  // Keep latest callbacks/data for the stable map-level click handler.
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  // Init once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: [center.lng, center.lat],
      zoom: 10,
    });
    mapRef.current = map;
    homeRef.current = new mapboxgl.Marker({ color: '#1d4ed8' }).setLngLat([center.lng, center.lat]).addTo(map);

    map.on('load', () => {
      map.addSource(RADIUS_SRC, { type: 'geojson', data: radiusFC(center, radiusMi) });
      map.addLayer({
        id: 'radius-fill',
        type: 'fill',
        source: RADIUS_SRC,
        paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.08 },
      });
      map.addLayer({
        id: 'radius-line',
        type: 'line',
        source: RADIUS_SRC,
        paint: { 'line-color': '#3b82f6', 'line-opacity': 0.4, 'line-width': 1 },
      });

      map.addSource(ROUTES_SRC, { type: 'geojson', data: routesFC(routes) });
      map.addLayer({
        id: 'routes-line',
        type: 'line',
        source: ROUTES_SRC,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-width': ['case', ['==', ['get', 'id'], selectedId ?? ''], 6, 3],
          'line-color': ['case', ['==', ['get', 'id'], selectedId ?? ''], '#EA580C', '#7c3aed'],
        },
      });
      loadedRef.current = true;
      updatePins();
    });

    map.on('click', (e) => onMapClickRef.current?.({ lng: e.lngLat.lng, lat: e.lngLat.lat }));

    return () => {
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updatePins() {
    const map = mapRef.current;
    if (!map) return;
    pinsRef.current.forEach((m) => m.remove());
    pinsRef.current = routes.map((r) => {
      const el = document.createElement('div');
      el.style.cssText =
        `width:18px;height:18px;border-radius:50%;border:2px solid #fff;cursor:pointer;` +
        `box-shadow:0 1px 3px rgba(0,0,0,.4);background:${r.id === selectedId ? '#EA580C' : '#7c3aed'}`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelect(r.id);
      });
      return new mapboxgl.Marker({ element: el }).setLngLat([r.originLng, r.originLat]).addTo(map);
    });
  }

  // Recenter + move Home + redraw radius when center/radius changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ center: [center.lng, center.lat], duration: 400 });
    homeRef.current?.setLngLat([center.lng, center.lat]);
    if (loadedRef.current) (map.getSource(RADIUS_SRC) as mapboxgl.GeoJSONSource)?.setData(radiusFC(center, radiusMi));
  }, [center, radiusMi]);

  // Update route overlays + pins when routes/selection change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource(ROUTES_SRC) as mapboxgl.GeoJSONSource)?.setData(routesFC(routes));
    map.setPaintProperty('routes-line', 'line-width', [
      'case',
      ['==', ['get', 'id'], selectedId ?? ''],
      6,
      3,
    ]);
    map.setPaintProperty('routes-line', 'line-color', [
      'case',
      ['==', ['get', 'id'], selectedId ?? ''],
      '#EA580C',
      '#7c3aed',
    ]);
    updatePins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, selectedId]);

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />;
}
