import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface LocationPickerProps {
  lat?: number;
  lng?: number;
  onSelect: (lat: number, lng: number) => void;
}

const DEFAULT_CENTER: [number, number] = [17.445, 78.349];

export function LocationPicker({ lat, lng, onSelect }: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      lat !== undefined && lng !== undefined ? [lat, lng] : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 15,
      attributionControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    if (lat !== undefined && lng !== undefined) {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#22d3ee',
        fillColor: '#06b6d4',
        fillOpacity: 0.75
      }).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const clickedLat = Number(e.latlng.lat.toFixed(6));
      const clickedLng = Number(e.latlng.lng.toFixed(6));

      if (markerRef.current) {
        markerRef.current.setLatLng([clickedLat, clickedLng]);
      } else {
        markerRef.current = L.circleMarker([clickedLat, clickedLng], {
          radius: 8,
          color: '#22d3ee',
          fillColor: '#06b6d4',
          fillOpacity: 0.75
        }).addTo(map);
      }

      onSelectRef.current(clickedLat, clickedLng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || lat === undefined || lng === undefined) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 8,
        color: '#22d3ee',
        fillColor: '#06b6d4',
        fillOpacity: 0.75
      }).addTo(mapRef.current);
    }
  }, [lat, lng]);

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        className="h-52 w-full rounded-lg border border-surface-border bg-canvas overflow-hidden"
        aria-label="Interactive OpenStreetMap location picker — click to set coordinates"
      />
      <p className="text-[11px] text-slate-400">
        Click anywhere on the map to pin approximate coordinates (exact coordinates are hidden from
        public feeds).
      </p>
    </div>
  );
}
