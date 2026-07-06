// Interactive follow-mode map for web (Mapbox GL JS): draws the route, shows a live
// location dot, and keeps the camera centered on the rider as they move.

import 'mapbox-gl/dist/mapbox-gl.css';

import mapboxgl from 'mapbox-gl';
import { useEffect, useRef } from 'react';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { connectorLine } from '@/lib/nav-progress';
import { gradientStops } from '@/lib/route-gradient';
import type { ElevationSample, LngLat } from '@/lib/types';

function connectorData(coords: LngLat[], position: LngLat | null) {
  const seg = connectorLine(coords, position);
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates: seg ? seg.map((c) => [c.lng, c.lat]) : [],
    },
  };
}

type NavMapProps = {
  coordinates: LngLat[];
  position: LngLat | null;
  /** Bump this number to force a recenter on the current position. */
  followKey?: number;
  profile?: ElevationSample[];
  distanceM?: number;
};

export function NavMap({ coordinates, position, followKey, profile, distanceM }: NavMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRef = useRef<mapboxgl.Marker | null>(null);

  // Init map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const first = coordinates[0];
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: first ? [first.lng, first.lat] : [-122.42, 37.77],
      zoom: 14,
    });
    mapRef.current = map;

    map.on('load', () => {
      map.addSource('route', {
        type: 'geojson',
        lineMetrics: true,
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: coordinates.map((c) => [c.lng, c.lat]),
          },
        },
      });

      // Color the line by steepness. line-gradient needs lineMetrics on the source;
      // a single-band route falls back to a solid line-color.
      const stops =
        profile && profile.length > 1 && distanceM
          ? gradientStops(profile, distanceM)
          : [{ t: 0, color: '#EA580C' }];

      const paint: any = { 'line-width': 5 };
      if (stops.length > 1) {
        const expr: any[] = ['step', ['line-progress'], stops[0].color];
        for (let i = 1; i < stops.length; i++) expr.push(stops[i].t, stops[i].color);
        paint['line-gradient'] = expr;
      } else {
        paint['line-color'] = stops[0].color;
      }

      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint,
      });

      // Dashed "leader" line linking the live dot to the route (drawn under the dot).
      map.addSource('connector', { type: 'geojson', data: connectorData(coordinates, position) });
      map.addLayer({
        id: 'connector-line',
        type: 'line',
        source: 'connector',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#2563EB', 'line-width': 3, 'line-dasharray': [1.5, 1.5], 'line-opacity': 0.8 },
      });

      // Destination marker at the end of the route.
      const last = coordinates[coordinates.length - 1];
      if (last) {
        new mapboxgl.Marker({ color: '#DC2626' }).setLngLat([last.lng, last.lat]).addTo(map);
      }

      if (coordinates.length > 1) {
        const bounds = new mapboxgl.LngLatBounds();
        coordinates.forEach((c) => bounds.extend([c.lng, c.lat]));
        map.fitBounds(bounds, { padding: 64, duration: 0 });
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move the location dot and follow it as the position updates.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !position) return;
    const lngLat: [number, number] = [position.lng, position.lat];
    if (!markerRef.current) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:18px;height:18px;border-radius:50%;background:#2563EB;' +
        'border:3px solid #fff;box-shadow:0 0 0 3px rgba(37,99,235,0.35)';
      markerRef.current = new mapboxgl.Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map);
    } else {
      markerRef.current.setLngLat(lngLat);
    }
    // Redraw the leader line so it keeps linking the dot to the route.
    const src = map.getSource('connector') as mapboxgl.GeoJSONSource | undefined;
    src?.setData(connectorData(coordinates, position) as never);
    map.easeTo({ center: lngLat, duration: 700 });
  }, [position, coordinates]);

  // Explicit recenter trigger.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !position || !followKey) return;
    map.easeTo({ center: [position.lng, position.lat], zoom: 15.5, duration: 500 });
  }, [followKey, position]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
