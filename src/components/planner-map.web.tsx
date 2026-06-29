// Web planner map (mapbox-gl): A/B pins, effort-colored route overlays, click-to-set
// the active waypoint, fit-bounds, a Layers/USGS basemap switch, and a Peaks (3D
// terrain) toggle. Native uses the static fallback (planner-map.tsx).
import 'mapbox-gl/dist/mapbox-gl.css';

import mapboxgl from 'mapbox-gl';
import { useEffect, useRef, useState } from 'react';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import type { PlannerMapProps } from '@/components/planner-map';
import type { EffortBucket, LngLat } from '@/lib/types';

export type { PlannerMapProps } from '@/components/planner-map';

const ROUTES_SRC = 'planner-routes';
const SF: LngLat = { lng: -122.4194, lat: 37.7749 };

type Basemap = 'outdoors' | 'satellite' | 'usgs';
const BASEMAP_LABEL: Record<Basemap, string> = {
  outdoors: 'Outdoors',
  satellite: 'Satellite',
  usgs: 'USGS Topo',
};
const BUCKET_COLOR: Record<EffortBucket, string> = {
  Easy: '#4f8f3a',
  Moderate: '#c9772b',
  Hard: '#b23a3a',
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

function routesFC(routes: PlannerMapProps['routes']): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: routes
      .map((r) => ({
        type: 'Feature' as const,
        properties: { id: r.id, color: BUCKET_COLOR[r.bucket] },
        geometry: {
          type: 'LineString' as const,
          coordinates: r.coordinates.map((c) => [c.lng, c.lat]),
        },
      }))
      .filter((f) => f.geometry.coordinates.length > 1),
  };
}

const lineWidth = (selectedId: string | null): any => [
  'case',
  ['==', ['get', 'id'], selectedId ?? ''],
  7,
  4,
];
const lineColor = (selectedId: string | null): any => [
  'case',
  ['==', ['get', 'id'], selectedId ?? ''],
  '#EA580C',
  ['get', 'color'],
];

export function PlannerMap({
  a,
  b,
  routes,
  selectedId,
  basemap,
  terrain,
  onMapClick,
  onSelect,
  onCycleBasemap,
  onToggleTerrain,
}: PlannerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const aRef = useRef<mapboxgl.Marker | null>(null);
  const bRef = useRef<mapboxgl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [tipOpen, setTipOpen] = useState(true);

  const state = useRef({ routes, selectedId, onMapClick, onSelect, a, b });
  state.current = { routes, selectedId, onMapClick, onSelect, a, b };

  function addOverlays() {
    const map = mapRef.current;
    if (!map) return;
    if (!map.getSource(ROUTES_SRC)) {
      map.addSource(ROUTES_SRC, { type: 'geojson', data: routesFC(state.current.routes) });
      map.addLayer({
        id: 'planner-routes-line',
        type: 'line',
        source: ROUTES_SRC,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-width': lineWidth(state.current.selectedId),
          'line-color': lineColor(state.current.selectedId),
        },
      });
      map.on('click', 'planner-routes-line', (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id != null) {
          (e.originalEvent as any).__routeClick = true;
          state.current.onSelect(String(id));
        }
      });
    }
    setReady(true);
  }

  function placeMarker(
    ref: React.MutableRefObject<mapboxgl.Marker | null>,
    point: LngLat | null,
    color: string,
  ) {
    const map = mapRef.current;
    if (!map) return;
    if (!point) {
      ref.current?.remove();
      ref.current = null;
      return;
    }
    if (!ref.current) ref.current = new mapboxgl.Marker({ color });
    ref.current.setLngLat([point.lng, point.lat]).addTo(map);
  }

  // Init once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const center = a ?? b ?? SF;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: basemapStyle('outdoors'),
      center: [center.lng, center.lat],
      zoom: 11,
    });
    mapRef.current = map;
    map.on('load', addOverlays);
    map.on('style.load', () => {
      if (mapRef.current?.isStyleLoaded()) addOverlays();
    });
    // Map click (not on a route line) sets the active waypoint.
    map.on('click', (e) => {
      if ((e.originalEvent as any).__routeClick) return;
      state.current.onMapClick({ lng: e.lngLat.lng, lat: e.lngLat.lat });
    });
    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Basemap switch (only on actual change; no-ops StrictMode double-invoke).
  const appliedBasemap = useRef<Basemap>('outdoors');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || basemap === appliedBasemap.current) return;
    appliedBasemap.current = basemap;
    setReady(false);
    map.setStyle(basemapStyle(basemap));
  }, [basemap]);

  // Terrain (Peaks) toggle.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!map.getSource('mapbox-dem')) {
      map.addSource('mapbox-dem', {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14,
      });
    }
    map.setTerrain(terrain ? { source: 'mapbox-dem', exaggeration: 1.4 } : null);
  }, [terrain, ready]);

  // A/B markers + fit bounds.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.resize();
    placeMarker(aRef, a, '#16A34A');
    placeMarker(bRef, b, '#DC2626');
    const pts: [number, number][] = [];
    if (a) pts.push([a.lng, a.lat]);
    if (b) pts.push([b.lng, b.lat]);
    routes.forEach((r) => r.coordinates.forEach((c) => pts.push([c.lng, c.lat])));
    if (pts.length === 1) {
      map.easeTo({ center: pts[0], duration: 400 });
    } else if (pts.length > 1) {
      const bounds = pts.reduce(
        (bb, p) => bb.extend(p),
        new mapboxgl.LngLatBounds(pts[0], pts[0]),
      );
      map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 400 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, routes]);

  // Route overlays + selection.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(ROUTES_SRC) as mapboxgl.GeoJSONSource)?.setData(routesFC(routes));
    if (map.getLayer('planner-routes-line')) {
      map.setPaintProperty('planner-routes-line', 'line-width', lineWidth(selectedId));
      map.setPaintProperty('planner-routes-line', 'line-color', lineColor(selectedId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, selectedId, ready]);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', left: 16, bottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <button onClick={onToggleTerrain} style={pillStyle(terrain)} title="Toggle 3D peaks">
          ⛰ Peaks
        </button>
        <button
          onClick={() => {
            onCycleBasemap();
            setTipOpen(false);
          }}
          style={layersStyle}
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

const layersStyle: React.CSSProperties = {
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
};

function pillStyle(active: boolean): React.CSSProperties {
  return {
    height: 36,
    padding: '0 12px',
    borderRadius: 18,
    border: '2px solid #fff',
    cursor: 'pointer',
    background: active ? '#EA580C' : '#fff',
    color: active ? '#fff' : '#333',
    boxShadow: '0 2px 8px rgba(0,0,0,.3)',
    fontSize: 12,
    fontWeight: 700,
  };
}
