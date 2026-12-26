import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, WifiOff } from 'lucide-react';
import type { GpsPoint, ThemeMode } from '../types/nova';

interface RouteMapProps {
  route: GpsPoint[];
  theme: ThemeMode;
  heightClass?: string;
  showEndMarker?: boolean;
  interactive?: boolean;
  recenterLabel?: string;
  offlineLabel?: string;
  emptyLabel?: string;
}

export function RouteMap({
  route,
  theme,
  heightClass = 'h-64',
  showEndMarker = false,
  interactive = true,
  recenterLabel = 'Center',
  offlineLabel = 'Map tiles unavailable offline — GPS route is still recording.',
  emptyLabel,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const startMarkerRef = useRef<L.CircleMarker | null>(null);
  const currentMarkerRef = useRef<L.CircleMarker | null>(null);
  const endMarkerRef = useRef<L.CircleMarker | null>(null);
  const [tileError, setTileError] = useState(false);

  const lineColor = theme === 'dark' ? '#B8FF00' : '#4D7C0F';
  const tileUrl =
    theme === 'dark'
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

  // Init Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      route.length > 0 ? [route[0].lat, route[0].lng] : [24.7136, 46.6753];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: route.length > 0 ? 15 : 4,
      zoomControl: false,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: false,
      touchZoom: interactive,
    });

    mapRef.current = map;

    const layer = L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
      subdomains: 'abcd',
    });
    layer.on('tileerror', () => setTileError(true));
    layer.on('tileload', () => setTileError(false));
    layer.addTo(map);
    tileLayerRef.current = layer;

    polylineRef.current = L.polyline([], {
      color: lineColor,
      weight: 4,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      polylineRef.current = null;
      startMarkerRef.current = null;
      currentMarkerRef.current = null;
      endMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap tile theme cleanly when switching light/dark mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextLayer = L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
      subdomains: 'abcd',
    });
    nextLayer.on('tileerror', () => setTileError(true));
    nextLayer.on('tileload', () => setTileError(false));
    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;

    polylineRef.current?.setStyle({ color: lineColor });
  }, [tileUrl, lineColor]);

  // Update route polyline and markers whenever GPS points arrive
  useEffect(() => {
    const map = mapRef.current;
    const line = polylineRef.current;
    if (!map || !line) return;

    const latLngs: [number, number][] = route.map((p) => [p.lat, p.lng]);
    line.setLatLngs(latLngs);

    if (latLngs.length === 0) {
      if (startMarkerRef.current) {
        map.removeLayer(startMarkerRef.current);
        startMarkerRef.current = null;
      }
      if (currentMarkerRef.current) {
        map.removeLayer(currentMarkerRef.current);
        currentMarkerRef.current = null;
      }
      if (endMarkerRef.current) {
        map.removeLayer(endMarkerRef.current);
        endMarkerRef.current = null;
      }
      return;
    }

    const startPt = latLngs[0];
    const lastPt = latLngs[latLngs.length - 1];

    if (!startMarkerRef.current) {
      startMarkerRef.current = L.circleMarker(startPt, {
        radius: 6,
        fillColor: '#FFFFFF',
        color: '#09090B',
        weight: 2,
        fillOpacity: 1,
      }).addTo(map);
    } else {
      startMarkerRef.current.setLatLng(startPt);
    }

    if (showEndMarker) {
      if (currentMarkerRef.current) {
        map.removeLayer(currentMarkerRef.current);
        currentMarkerRef.current = null;
      }
      if (!endMarkerRef.current) {
        endMarkerRef.current = L.circleMarker(lastPt, {
          radius: 7,
          fillColor: '#EF4444',
          color: '#FFFFFF',
          weight: 2,
          fillOpacity: 1,
        }).addTo(map);
      } else {
        endMarkerRef.current.setLatLng(lastPt);
      }
      if (latLngs.length >= 2) {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 17 });
      } else {
        map.setView(lastPt, 16);
      }
    } else {
      if (endMarkerRef.current) {
        map.removeLayer(endMarkerRef.current);
        endMarkerRef.current = null;
      }
      if (!currentMarkerRef.current) {
        currentMarkerRef.current = L.circleMarker(lastPt, {
          radius: 8,
          fillColor: lineColor,
          color: '#09090B',
          weight: 3,
          fillOpacity: 1,
        }).addTo(map);
      } else {
        currentMarkerRef.current.setLatLng(lastPt);
        currentMarkerRef.current.setStyle({ fillColor: lineColor });
      }
      if (latLngs.length === 1) {
        map.setView(lastPt, 16);
      } else {
        map.panTo(lastPt, { animate: true, duration: 0.4 });
      }
    }
  }, [route, showEndMarker, lineColor]);

  // Keep map dimensions accurate inside tabs/modals
  useEffect(() => {
    const t = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => window.clearTimeout(t);
  }, [heightClass]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (route.length >= 2 && showEndMarker) {
      map.fitBounds(
        L.latLngBounds(route.map((p) => [p.lat, p.lng] as [number, number])),
        { padding: [28, 28], maxZoom: 17 }
      );
    } else if (route.length > 0) {
      const last = route[route.length - 1];
      map.setView([last.lat, last.lng], 16, { animate: true });
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          map.setView([pos.coords.latitude, pos.coords.longitude], 15, { animate: true });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  };

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />

      {tileError && (
        <div className="pointer-events-none absolute top-3 inset-x-3 z-[400] flex items-center gap-2 rounded-xl bg-zinc-950/85 px-3 py-2 text-xs text-amber-300 backdrop-blur-sm">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{offlineLabel}</span>
        </div>
      )}

      {emptyLabel && route.length === 0 && (
        <div className="pointer-events-none absolute bottom-3 start-3 end-14 z-[400] rounded-xl bg-zinc-950/75 px-3 py-2 text-xs text-zinc-200 backdrop-blur-sm">
          {emptyLabel}
        </div>
      )}

      {interactive && (
        <button
          type="button"
          onClick={handleRecenter}
          title={recenterLabel}
          aria-label={recenterLabel}
          className="absolute bottom-3 end-3 z-[400] flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950/85 text-[#B8FF00] shadow-md backdrop-blur-sm transition hover:bg-zinc-900 active:scale-95"
        >
          <Crosshair className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
