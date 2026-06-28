// Web Explore map (mapbox-gl). Phase 1: basemap centered on the search center with
// a Home marker. Phase 2 adds route overlays, pins, radius circle, click-to-center.
import 'mapbox-gl/dist/mapbox-gl.css';

import mapboxgl from 'mapbox-gl';
import { useEffect, useRef } from 'react';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import type { ExploreMapProps } from '@/components/explore-map';

export type { ExploreMapProps } from '@/components/explore-map';

export function ExploreMap({ center }: ExploreMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const homeRef = useRef<mapboxgl.Marker | null>(null);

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
    homeRef.current = new mapboxgl.Marker({ color: '#EA580C' })
      .setLngLat([center.lng, center.lat])
      .addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter when the search center changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ center: [center.lng, center.lat], duration: 400 });
    homeRef.current?.setLngLat([center.lng, center.lat]);
  }, [center]);

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />;
}
