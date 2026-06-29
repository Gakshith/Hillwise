// Web Explore map (mapbox-gl): basemap + route line overlays, start pins, a Home
// marker, a search-radius circle, click-to-set-center, and a Layers button that
// cycles Outdoors → Satellite → USGS Topo. Native uses the static fallback.
import 'mapbox-gl/dist/mapbox-gl.css';

import mapboxgl from 'mapbox-gl';
import { useEffect, useRef, useState } from 'react';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import type { ExploreMapProps } from '@/components/explore-map';
import type { ExploreRoute } from '@/lib/explore';
import type { LngLat } from '@/lib/types';

export type { ExploreMapProps } from '@/components/explore-map';

const ROUTES_SRC = 'explore-routes';
const RADIUS_SRC = 'explore-radius';

type Basemap = 'outdoors' | 'satellite' | 'usgs';
const BASEMAP_ORDER: Basemap[] = ['outdoors', 'satellite', 'usgs'];
const BASEMAP_LABEL: Record<Basemap, string> = {
  outdoors: 'Outdoors',
  satellite: 'Satellite',
  usgs: 'USGS Topo',
};

function basemapStyle(b: Basemap): mapboxgl.StyleSpecification | string {
  if (b === 'outdoors') return 'mapbox://styles/mapbox/outdoors-v12';
  if (b === 'satellite') return 'mapbox://styles/mapbox/satellite-streets-v12';
  return {
    version: 8,
    sources: {
      usgs: {
        type: 'raster',
        tiles: ['https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        attribution: 'USGS The National Map',
      },
    },
    layers: [{ id: 'usgs', type: 'raster', source: 'usgs' }],
  };
}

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

const lineWidth = (selectedId: string | null): any => [
  'case',
  ['==', ['get', 'id'], selectedId ?? ''],
  6,
  3,
];
const lineColor = (selectedId: string | null): any => [
  'case',
  ['==', ['get', 'id'], selectedId ?? ''],
  '#EA580C',
  '#7c3aed',
];

export function ExploreMap({ center, radiusMi, routes, selectedId, onSelect, onMapClick }: ExploreMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const homeRef = useRef<mapboxgl.Marker | null>(null);
  const pinsRef = useRef<mapboxgl.Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [basemap, setBasemap] = useState<Basemap>('outdoors');
  const [tipOpen, setTipOpen] = useState(true);

  // Latest values for stable callbacks / style.load re-adds.
  const state = useRef({ center, radiusMi, routes, selectedId, onMapClick, onSelect });
  state.current = { center, radiusMi, routes, selectedId, onMapClick, onSelect };

  function addOverlays() {
    const map = mapRef.current;
    if (!map) return;
    const { center: c, radiusMi: rad, routes: rs } = state.current;
    if (!map.getSource(RADIUS_SRC)) {
      map.addSource(RADIUS_SRC, { type: 'geojson', data: radiusFC(c, rad) });
      map.addLayer({ id: 'radius-fill', type: 'fill', source: RADIUS_SRC, paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.08 } });
      map.addLayer({ id: 'radius-line', type: 'line', source: RADIUS_SRC, paint: { 'line-color': '#3b82f6', 'line-opacity': 0.4, 'line-width': 1 } });
    }
    if (!map.getSource(ROUTES_SRC)) {
      map.addSource(ROUTES_SRC, { type: 'geojson', data: routesFC(rs) });
      map.addLayer({
        id: 'routes-line',
        type: 'line',
        source: ROUTES_SRC,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-width': lineWidth(state.current.selectedId), 'line-color': lineColor(state.current.selectedId) },
      });
    }
    updatePins();
    setReady(true);
  }

  function updatePins() {
    const map = mapRef.current;
    if (!map) return;
    pinsRef.current.forEach((m) => m.remove());
    pinsRef.current = state.current.routes.map((r) => {
      const el = document.createElement('div');
      el.style.cssText =
        `width:18px;height:18px;border-radius:50%;border:2px solid #fff;cursor:pointer;` +
        `box-shadow:0 1px 3px rgba(0,0,0,.4);background:${r.id === state.current.selectedId ? '#EA580C' : '#7c3aed'}`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.current.onSelect(r.id);
      });
      return new mapboxgl.Marker({ element: el }).setLngLat([r.originLng, r.originLat]).addTo(map);
    });
  }

  // Init once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: basemapStyle('outdoors'),
      center: [center.lng, center.lat],
      zoom: 10,
    });
    mapRef.current = map;
    homeRef.current = new mapboxgl.Marker({ color: '#1d4ed8' }).setLngLat([center.lng, center.lat]).addTo(map);
    map.on('load', addOverlays);
    // After a basemap switch, mapbox fires style.load — re-add overlays.
    map.on('style.load', () => {
      if (mapRef.current && mapRef.current.isStyleLoaded()) addOverlays();
    });
    map.on('click', (e) => state.current.onMapClick?.({ lng: e.lngLat.lng, lat: e.lngLat.lat }));
    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap only when it actually changes from what's applied (the map inits
  // with 'outdoors'; this also no-ops React StrictMode's double-invoke on mount).
  const appliedBasemap = useRef<Basemap>('outdoors');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || basemap === appliedBasemap.current) return;
    appliedBasemap.current = basemap;
    setReady(false);
    map.setStyle(basemapStyle(basemap));
  }, [basemap]);

  // Recenter + radius + keep the GL canvas sized to its container.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.resize();
    map.easeTo({ center: [center.lng, center.lat], duration: 400 });
    homeRef.current?.setLngLat([center.lng, center.lat]);
    if (ready) (map.getSource(RADIUS_SRC) as mapboxgl.GeoJSONSource)?.setData(radiusFC(center, radiusMi));
  }, [center, radiusMi, ready]);

  // Routes / selection. Re-runs when the map becomes ready (so pins/lines apply even
  // if routes arrived before the style finished loading).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(ROUTES_SRC) as mapboxgl.GeoJSONSource)?.setData(routesFC(routes));
    if (map.getLayer('routes-line')) {
      map.setPaintProperty('routes-line', 'line-width', lineWidth(selectedId));
      map.setPaintProperty('routes-line', 'line-color', lineColor(selectedId));
    }
    updatePins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, selectedId, ready]);

  const cycleBasemap = () => {
    const next = BASEMAP_ORDER[(BASEMAP_ORDER.indexOf(basemap) + 1) % BASEMAP_ORDER.length];
    setBasemap(next);
    setTipOpen(false);
  };

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', left: 16, bottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          onClick={cycleBasemap}
          style={{
            width: 56,
            height: 56,
            borderRadius: 12,
            border: '2px solid #fff',
            cursor: 'pointer',
            background: '#e7e2d4',
            boxShadow: '0 2px 8px rgba(0,0,0,.3)',
            fontSize: 11,
            fontWeight: 700,
            color: '#333',
          }}
          title="Switch basemap">
          {BASEMAP_LABEL[basemap]}
        </button>
        {tipOpen && (
          <span style={{ background: '#111', color: '#fff', padding: '8px 12px', borderRadius: 16, fontSize: 13, whiteSpace: 'nowrap' }}>
            Try the new USGS Map!
          </span>
        )}
      </div>
    </div>
  );
}
