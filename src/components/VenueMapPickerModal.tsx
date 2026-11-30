/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Crosshair,
  ExternalLink,
  Layers,
  Link2,
  Loader2,
  Map as MapIcon,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { env } from '../config/env';
import {
  hasGoogleMapsAuthFailed,
  loadGoogleMapsApi,
  onGoogleMapsAuthFailure,
} from '../services/googleMapsLoader';
import {
  buildGoogleMapsUrl,
  formatCoord,
  isGenericMunicipalAddress,
  parseMapInput,
  RIONEGRO_DEFAULT_CENTER,
} from '../utils/mapLinks';

export interface VenueMapSelection {
  lat: number;
  lng: number;
  suggestedName?: string;
  suggestedAddress?: string;
  applySuggestedName: boolean;
  applySuggestedAddress: boolean;
}

interface VenueMapPickerModalProps {
  isOpen: boolean;
  initialLat?: number;
  initialLng?: number;
  initialName?: string;
  initialAddress?: string;
  onClose: () => void;
  onConfirm: (selection: VenueMapSelection) => void;
}

type MapEngine = 'google' | 'leaflet';
type MapStyle = 'streets' | 'satellite';

interface SearchResultItem {
  id: string;
  name: string;
  address: string;
  lat?: number;
  lng?: number;
  placePrediction?: any;
}

function createPinDivIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rionegro-map-pin-icon',
    html: `
      <div style="position:relative;width:36px;height:44px;transform:translate(-18px,-42px);">
        <svg viewBox="0 0 36 44" width="36" height="44" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 5px rgba(14,42,71,0.45));">
          <path d="M18 2C9.716 2 3 8.716 3 17c0 10.5 15 25 15 25s15-14.5 15-25C33 8.716 26.284 2 18 2z" fill="#C20E1A" stroke="#FFFFFF" stroke-width="2.5"/>
          <circle cx="18" cy="17" r="6" fill="#FFFFFF"/>
          <circle cx="18" cy="17" r="2.8" fill="#16325C"/>
        </svg>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export const VenueMapPickerModal: React.FC<VenueMapPickerModalProps> = ({
  isOpen,
  initialLat,
  initialLng,
  initialName = '',
  initialAddress = '',
  onClose,
  onConfirm,
}) => {
  const hasInitialCoords =
    typeof initialLat === 'number' &&
    Number.isFinite(initialLat) &&
    typeof initialLng === 'number' &&
    Number.isFinite(initialLng);

  const safeInitialLat = hasInitialCoords ? initialLat : RIONEGRO_DEFAULT_CENTER.lat;
  const safeInitialLng = hasInitialCoords ? initialLng : RIONEGRO_DEFAULT_CENTER.lng;

  const canAttemptGoogle = env.hasGoogleMapsApiKey && !hasGoogleMapsAuthFailed();

  const [engine, setEngine] = useState<MapEngine>(canAttemptGoogle ? 'google' : 'leaflet');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>('satellite');
  const [engineReadyTick, setEngineReadyTick] = useState(0);

  const [selectedLat, setSelectedLat] = useState(safeInitialLat);
  const [selectedLng, setSelectedLng] = useState(safeInitialLng);
  const [hasPickedLocation, setHasPickedLocation] = useState(hasInitialCoords);
  const [suggestedName, setSuggestedName] = useState<string>('');
  const [suggestedAddress, setSuggestedAddress] = useState<string>('');
  const [applySuggestedName, setApplySuggestedName] = useState(false);
  const [applySuggestedAddress, setApplySuggestedAddress] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Google Maps refs (Places API New)
  const gMapRef = useRef<any>(null);
  const gMarkerRef = useRef<any>(null);
  const gPlacesLibRef = useRef<any>(null);
  const gSessionTokenRef = useRef<any>(null);
  const gGeocoderRef = useRef<any>(null);

  // Leaflet refs
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletMarkerRef = useRef<L.Marker | null>(null);
  const leafletStreetsLayerRef = useRef<L.TileLayer | null>(null);
  const leafletSatLayerRef = useRef<L.LayerGroup | null>(null);

  const initialNameRef = useRef(initialName);
  initialNameRef.current = initialName;

  const hasInitialCoordsRef = useRef(hasInitialCoords);
  hasInitialCoordsRef.current = hasInitialCoords;

  const hasPickedLocationRef = useRef(hasPickedLocation);
  hasPickedLocationRef.current = hasPickedLocation;

  const selectedLatRef = useRef(selectedLat);
  selectedLatRef.current = selectedLat;

  const selectedLngRef = useRef(selectedLng);
  selectedLngRef.current = selectedLng;

  const engineRef = useRef(engine);
  engineRef.current = engine;

  const autoSearchDoneRef = useRef(false);
  const suppressAutocompleteForRef = useRef('');

  // Reset state whenever modal opens or closes
  useEffect(() => {
    const preferredEngine: MapEngine =
      env.hasGoogleMapsApiKey && !hasGoogleMapsAuthFailed() ? 'google' : 'leaflet';

    if (!isOpen) {
      setEngineReadyTick(0);
      setEngine(preferredEngine);
      return;
    }

    const validInitial =
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      typeof initialLng === 'number' &&
      Number.isFinite(initialLng);
    const lat = validInitial ? initialLat : RIONEGRO_DEFAULT_CENTER.lat;
    const lng = validInitial ? initialLng : RIONEGRO_DEFAULT_CENTER.lng;
    const trimmedInitialName = initialName.trim();

    setSelectedLat(lat);
    setSelectedLng(lng);
    selectedLatRef.current = lat;
    selectedLngRef.current = lng;
    setHasPickedLocation(validInitial);
    hasPickedLocationRef.current = validInitial;
    setSuggestedName('');
    setSuggestedAddress(initialAddress || '');
    setApplySuggestedName(!trimmedInitialName);
    setApplySuggestedAddress(true);
    setSearchQuery(trimmedInitialName);
    setSearchResults([]);
    setStatusMessage(
      validInitial
        ? null
        : trimmedInitialName
          ? `Buscando "${trimmedInitialName}" en el mapa...`
          : 'Haz clic en la cancha o búscala arriba para fijar el pin.'
    );
    setFallbackNotice(null);
    setEngineReadyTick(0);
    setEngine(preferredEngine);
    autoSearchDoneRef.current = false;
    suppressAutocompleteForRef.current = trimmedInitialName;
  }, [isOpen, initialLat, initialLng, initialName, initialAddress]);

  // Listen to Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const updatePointOnActiveMap = useCallback(
    (lat: number, lng: number, zoom?: number, markPicked = true) => {
      setSelectedLat(lat);
      setSelectedLng(lng);
      selectedLatRef.current = lat;
      selectedLngRef.current = lng;
      if (markPicked) {
        setHasPickedLocation(true);
        hasPickedLocationRef.current = true;
      }

      const activeEngine = engineRef.current;
      if (activeEngine === 'google' && gMapRef.current && gMarkerRef.current) {
        const pos = { lat, lng };
        if (markPicked) {
          gMarkerRef.current.setPosition(pos);
          if (!gMarkerRef.current.getMap()) {
            gMarkerRef.current.setMap(gMapRef.current);
          }
        }
        gMapRef.current.panTo(pos);
        if (zoom) gMapRef.current.setZoom(zoom);
      } else if (activeEngine === 'leaflet' && leafletMapRef.current && leafletMarkerRef.current) {
        if (markPicked) {
          leafletMarkerRef.current.setLatLng([lat, lng]);
          if (!leafletMapRef.current.hasLayer(leafletMarkerRef.current)) {
            leafletMarkerRef.current.addTo(leafletMapRef.current);
          }
        }
        leafletMapRef.current.setView([lat, lng], zoom ?? leafletMapRef.current.getZoom(), {
          animate: true,
        });
      }
    },
    []
  );

  const reverseGeocodeLeaflet = useCallback(async (lat: number, lng: number) => {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=es`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      const addr = data?.address as Record<string, string | undefined> | undefined;
      if (addr) {
        const street = [addr.road, addr.house_number].filter(Boolean).join(' ').trim();
        const locality =
          addr.neighbourhood ||
          addr.suburb ||
          addr.quarter ||
          addr.hamlet ||
          addr.village ||
          addr.residential ||
          '';
        const city = addr.town || addr.city || addr.municipality || '';
        const structured = [street, locality, city]
          .map((s) => s.trim())
          .filter(Boolean)
          .filter(
            (s, idx, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === idx
          )
          .join(', ');
        if (structured) {
          setSuggestedAddress(structured);
          return;
        }
      }
      if (typeof data?.display_name === 'string' && data.display_name.trim()) {
        const parts = data.display_name
          .split(',')
          .map((p: string) => p.trim())
          .filter(Boolean);
        const concise = parts.slice(0, 3).join(', ');
        if (concise) {
          setSuggestedAddress(concise);
        }
      }
    } catch {
      // Silencioso: la geocodificación inversa es opcional
    }
  }, []);

  const reverseGeocodeGoogle = useCallback(
    (lat: number, lng: number) => {
      if (!gGeocoderRef.current) {
        void reverseGeocodeLeaflet(lat, lng);
        return;
      }
      try {
        gGeocoderRef.current.geocode(
          { location: { lat, lng } },
          (results: any[] | null, status: string) => {
            if (status === 'OK' && results && results.length > 0) {
              const candidates = results
                .map((r) =>
                  typeof r?.formatted_address === 'string' ? r.formatted_address.trim() : ''
                )
                .filter(Boolean);
              const bestSpecific = candidates.find(
                (addr) =>
                  !isGenericMunicipalAddress(addr) && !/^[A-Z0-9]{4}\+[A-Z0-9]{2,}/i.test(addr)
              );
              if (bestSpecific) {
                setSuggestedAddress(bestSpecific);
                return;
              }
            }
            void reverseGeocodeLeaflet(lat, lng);
          }
        );
      } catch {
        void reverseGeocodeLeaflet(lat, lng);
      }
    },
    [reverseGeocodeLeaflet]
  );

  // Initialize Google Maps engine
  useEffect(() => {
    if (!isOpen || engine !== 'google') return;

    let cancelled = false;
    setGoogleLoading(true);

    const unsubscribeAuth = onGoogleMapsAuthFailure(() => {
      if (cancelled) return;
      setFallbackNotice(
        'Google Maps rechazó la API Key o el dominio actual. Se activó automáticamente el mapa de respaldo (Leaflet).'
      );
      setEngine('leaflet');
    });

    loadGoogleMapsApi(env.googleMapsApiKey)
      .then(async (gmaps) => {
        if (cancelled || !mapContainerRef.current) return;

        let placesLib: any = null;
        try {
          if (typeof gmaps.importLibrary === 'function') {
            placesLib = await gmaps.importLibrary('places');
          } else if (gmaps.places) {
            placesLib = gmaps.places;
          }
        } catch {
          placesLib = gmaps.places || null;
        }
        if (cancelled || !mapContainerRef.current) return;

        const center = { lat: selectedLatRef.current, lng: selectedLngRef.current };
        const map = new gmaps.Map(mapContainerRef.current, {
          center,
          zoom: hasPickedLocationRef.current ? 16 : 14,
          mapTypeId: mapStyle === 'satellite' ? 'hybrid' : 'roadmap',
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          clickableIcons: true,
        });

        const marker = new gmaps.Marker({
          position: center,
          map: hasPickedLocationRef.current ? map : null,
          draggable: true,
          title: 'Arrastra para ajustar la ubicación exacta de la cancha',
        });

        const geocoder = new gmaps.Geocoder();

        gMapRef.current = map;
        gMarkerRef.current = marker;
        gPlacesLibRef.current = placesLib;
        gSessionTokenRef.current = placesLib?.AutocompleteSessionToken
          ? new placesLib.AutocompleteSessionToken()
          : null;
        gGeocoderRef.current = geocoder;

        // Click on map or Google POI (usando Places API New: Place.fetchFields)
        map.addListener('click', async (event: any) => {
          if (!event?.latLng) return;
          const lat = event.latLng.lat();
          const lng = event.latLng.lng();
          marker.setPosition({ lat, lng });
          if (!marker.getMap()) {
            marker.setMap(map);
          }
          setSelectedLat(lat);
          setSelectedLng(lng);
          setHasPickedLocation(true);
          hasPickedLocationRef.current = true;
          setSearchResults([]);

          if (event.placeId && placesLib?.Place) {
            event.stop();
            try {
              const place = new placesLib.Place({
                id: event.placeId,
                requestedLanguage: 'es',
              });
              await place.fetchFields({
                fields: ['displayName', 'formattedAddress', 'location'],
              });
              const pLat = place.location?.lat?.() ?? lat;
              const pLng = place.location?.lng?.() ?? lng;
              marker.setPosition({ lat: pLat, lng: pLng });
              setSelectedLat(pLat);
              setSelectedLng(pLng);
              setHasPickedLocation(true);
              hasPickedLocationRef.current = true;
              if (place.displayName) {
                setSuggestedName(place.displayName);
                setApplySuggestedName(!initialNameRef.current.trim());
              }
              const poiAddress =
                typeof place.formattedAddress === 'string' ? place.formattedAddress.trim() : '';
              if (poiAddress) {
                setSuggestedAddress(poiAddress);
              }
              if (!poiAddress || isGenericMunicipalAddress(poiAddress)) {
                reverseGeocodeGoogle(pLat, pLng);
              }
              setStatusMessage(
                `Punto de interés seleccionado: ${place.displayName || 'Ubicación'}`
              );
            } catch {
              setStatusMessage('Coordenadas actualizadas desde el mapa.');
              reverseGeocodeGoogle(lat, lng);
            }
          } else {
            setStatusMessage('Coordenadas actualizadas desde el mapa.');
            reverseGeocodeGoogle(lat, lng);
          }
        });

        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          const lat = pos.lat();
          const lng = pos.lng();
          setSelectedLat(lat);
          setSelectedLng(lng);
          setHasPickedLocation(true);
          hasPickedLocationRef.current = true;
          setStatusMessage('Pin ajustado manualmente.');
          reverseGeocodeGoogle(lat, lng);
        });

        setGoogleLoading(false);
        setEngineReadyTick((n) => n + 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGoogleLoading(false);
        const reason = err instanceof Error ? err.message : 'No se pudo inicializar Google Maps';
        setFallbackNotice(`${reason}. Usando mapa de respaldo (Leaflet).`);
        setEngine('leaflet');
      });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      const gEvent = (window as unknown as { google?: { maps?: { event?: { clearInstanceListeners?: (inst: unknown) => void } } } }).google?.maps?.event;
      if (gMarkerRef.current) {
        gEvent?.clearInstanceListeners?.(gMarkerRef.current);
        gMarkerRef.current.setMap(null);
      }
      if (gMapRef.current) {
        gEvent?.clearInstanceListeners?.(gMapRef.current);
      }
      gMapRef.current = null;
      gMarkerRef.current = null;
      gPlacesLibRef.current = null;
      gSessionTokenRef.current = null;
      gGeocoderRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, engine]);

  // Initialize Leaflet engine
  useEffect(() => {
    if (!isOpen || engine !== 'leaflet' || !mapContainerRef.current) return;

    const container = mapContainerRef.current;
    container.replaceChildren();

    const map = L.map(container, {
      center: [selectedLatRef.current, selectedLngRef.current],
      zoom: hasPickedLocationRef.current ? 16 : 14,
      zoomControl: true,
    });

    const streetsLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    });

    const esriSat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: '&copy; Esri World Imagery',
      }
    );
    const esriLabels = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        opacity: 0.9,
      }
    );
    const satGroup = L.layerGroup([esriSat, esriLabels]);

    if (mapStyle === 'satellite') {
      satGroup.addTo(map);
    } else {
      streetsLayer.addTo(map);
    }

    const marker = L.marker([selectedLatRef.current, selectedLngRef.current], {
      draggable: true,
      icon: createPinDivIcon(),
    });
    if (hasPickedLocationRef.current) {
      marker.addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      if (!map.hasLayer(marker)) {
        marker.addTo(map);
      }
      setSelectedLat(lat);
      setSelectedLng(lng);
      setHasPickedLocation(true);
      hasPickedLocationRef.current = true;
      setSearchResults([]);
      setStatusMessage('Coordenadas actualizadas desde el mapa.');
      void reverseGeocodeLeaflet(lat, lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setSelectedLat(pos.lat);
      setSelectedLng(pos.lng);
      setHasPickedLocation(true);
      hasPickedLocationRef.current = true;
      setStatusMessage('Pin ajustado manualmente.');
      void reverseGeocodeLeaflet(pos.lat, pos.lng);
    });

    leafletMapRef.current = map;
    leafletMarkerRef.current = marker;
    leafletStreetsLayerRef.current = streetsLayer;
    leafletSatLayerRef.current = satGroup;

    // Ensure proper tile layout after modal animation
    const resizeTimer = window.setTimeout(() => {
      if (leafletMapRef.current === map) {
        map.invalidateSize();
      }
    }, 150);

    setEngineReadyTick((n) => n + 1);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
      leafletStreetsLayerRef.current = null;
      leafletSatLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, engine]);

  // Sync map style (streets / satellite) on active engine
  useEffect(() => {
    if (!isOpen) return;

    if (engine === 'google' && gMapRef.current) {
      gMapRef.current.setMapTypeId(mapStyle === 'satellite' ? 'hybrid' : 'roadmap');
    } else if (
      engine === 'leaflet' &&
      leafletMapRef.current &&
      leafletStreetsLayerRef.current &&
      leafletSatLayerRef.current
    ) {
      const map = leafletMapRef.current;
      const streets = leafletStreetsLayerRef.current;
      const sat = leafletSatLayerRef.current;
      if (mapStyle === 'satellite') {
        if (map.hasLayer(streets)) map.removeLayer(streets);
        if (!map.hasLayer(sat)) sat.addTo(map);
      } else {
        if (map.hasLayer(sat)) map.removeLayer(sat);
        if (!map.hasLayer(streets)) streets.addTo(map);
      }
    }
  }, [isOpen, engine, mapStyle]);

  // Live autocomplete with Places API (New) while typing in Google mode
  useEffect(() => {
    if (!isOpen || engine !== 'google') return;
    const raw = searchQuery.trim();
    if (raw === suppressAutocompleteForRef.current) {
      return;
    }
    if (raw.length < 3 || parseMapInput(raw)) {
      if (!raw) setSearchResults([]);
      return;
    }
    const placesLib = gPlacesLibRef.current;
    if (!placesLib?.AutocompleteSuggestion?.fetchAutocompleteSuggestions) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (!gSessionTokenRef.current && placesLib.AutocompleteSessionToken) {
          gSessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: raw,
            sessionToken: gSessionTokenRef.current || undefined,
            includedRegionCodes: ['co'],
            language: 'es',
            locationBias: {
              center: {
                lat: RIONEGRO_DEFAULT_CENTER.lat,
                lng: RIONEGRO_DEFAULT_CENTER.lng,
              },
              radius: 15000,
            },
          });
        if (cancelled) return;
        const mapped: SearchResultItem[] = (suggestions || [])
          .filter((s: any) => s?.placePrediction)
          .slice(0, 5)
          .map((s: any, idx: number) => {
            const pred = s.placePrediction;
            return {
              id: pred.placeId || `g-auto-${idx}`,
              name: pred.mainText?.text || pred.text?.text || raw,
              address: pred.secondaryText?.text || '',
              placePrediction: pred,
            };
          });
        setSearchResults(mapped);
      } catch {
        // Silencioso mientras escribe; el usuario puede presionar Buscar
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, engine, searchQuery]);

  const handleSelectSearchResult = useCallback(
    async (item: SearchResultItem) => {
      setSearchResults([]);

      // Si proviene de AutocompleteSuggestion (Places API New), obtener coordenadas con fetchFields
      if (item.placePrediction && typeof item.placePrediction.toPlace === 'function') {
        setSearching(true);
        try {
          const place = item.placePrediction.toPlace();
          await place.fetchFields({
            fields: ['displayName', 'formattedAddress', 'location'],
          });
          if (gPlacesLibRef.current?.AutocompleteSessionToken) {
            gSessionTokenRef.current = new gPlacesLibRef.current.AutocompleteSessionToken();
          }
          const lat =
            typeof place.location?.lat === 'function' ? place.location.lat() : place.location?.lat;
          const lng =
            typeof place.location?.lng === 'function' ? place.location.lng() : place.location?.lng;
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            const finalName = place.displayName || item.name;
            const finalAddress =
              typeof place.formattedAddress === 'string'
                ? place.formattedAddress.trim()
                : item.address.trim();
            updatePointOnActiveMap(lat, lng, 17, true);
            setSuggestedName(finalName);
            if (finalAddress) {
              setSuggestedAddress(finalAddress);
            }
            if (!finalAddress || isGenericMunicipalAddress(finalAddress)) {
              reverseGeocodeGoogle(lat, lng);
            }
            setApplySuggestedName(!initialNameRef.current.trim());
            setStatusMessage(`Ubicado en Google Places: ${finalName}`);
          } else {
            setStatusMessage('No se pudieron obtener las coordenadas de ese lugar.');
          }
        } catch {
          setStatusMessage('No se pudo cargar el detalle de ese lugar en Google Places.');
        } finally {
          setSearching(false);
        }
        return;
      }

      if (typeof item.lat === 'number' && typeof item.lng === 'number') {
        const finalAddress = item.address.trim();
        updatePointOnActiveMap(item.lat, item.lng, 17, true);
        setSuggestedName(item.name);
        if (finalAddress) {
          setSuggestedAddress(finalAddress);
        }
        if (!finalAddress || isGenericMunicipalAddress(finalAddress)) {
          if (engineRef.current === 'google') {
            reverseGeocodeGoogle(item.lat, item.lng);
          } else {
            void reverseGeocodeLeaflet(item.lat, item.lng);
          }
        }
        setApplySuggestedName(!initialNameRef.current.trim());
        setStatusMessage(`Ubicación seleccionada: ${item.name}`);
      }
    },
    [reverseGeocodeGoogle, reverseGeocodeLeaflet, updatePointOnActiveMap]
  );

  const runSearch = useCallback(
    async (rawInput: string, options?: { autoSelectSingle?: boolean }) => {
      const raw = rawInput.trim();
      if (!raw) return;

      const autoSelectSingle = options?.autoSelectSingle ?? true;
      setStatusMessage(null);
      setSearchResults([]);

      // 1. Primero comprobar si el usuario pegó un enlace de Google Maps o coordenadas directas
      const parsed = parseMapInput(raw);
      if (parsed) {
        updatePointOnActiveMap(parsed.lat, parsed.lng, 17, true);
        if (parsed.label) {
          setSuggestedName(parsed.label);
          setApplySuggestedName(!initialNameRef.current.trim());
        }
        setStatusMessage(
          `Coordenadas extraídas correctamente (${formatCoord(parsed.lat)}, ${formatCoord(parsed.lng)}).`
        );
        if (engineRef.current === 'google') {
          reverseGeocodeGoogle(parsed.lat, parsed.lng);
        } else {
          void reverseGeocodeLeaflet(parsed.lat, parsed.lng);
        }
        return;
      }

      // 2. Búsqueda con Google Places API (New): Place.searchByText
      const placesLib = gPlacesLibRef.current;
      if (engineRef.current === 'google' && placesLib?.Place?.searchByText) {
        setSearching(true);
        try {
          const queryWithCity = /rionegro|antioquia/i.test(raw)
            ? raw
            : `${raw}, Rionegro, Antioquia`;
          const { places } = await placesLib.Place.searchByText({
            textQuery: queryWithCity,
            fields: ['displayName', 'formattedAddress', 'location'],
            locationBias: {
              center: { lat: RIONEGRO_DEFAULT_CENTER.lat, lng: RIONEGRO_DEFAULT_CENTER.lng },
              radius: 15000,
            },
            maxResultCount: 5,
            language: 'es',
            region: 'CO',
          });

          const mapped: SearchResultItem[] = (places || [])
            .filter((p: any) => p?.location)
            .map((p: any, idx: number) => ({
              id: p.id || `g-${idx}`,
              name: p.displayName || raw,
              address: p.formattedAddress || '',
              lat: typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat,
              lng: typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng,
            }))
            .filter(
              (item: SearchResultItem) => Number.isFinite(item.lat) && Number.isFinite(item.lng)
            );

          setSearchResults(mapped);
          if (mapped.length === 1 && autoSelectSingle) {
            await handleSelectSearchResult(mapped[0]);
          } else if (mapped.length > 0) {
            const first = mapped[0];
            if (
              !hasPickedLocationRef.current &&
              typeof first.lat === 'number' &&
              typeof first.lng === 'number'
            ) {
              updatePointOnActiveMap(first.lat, first.lng, 15, false);
            }
            setStatusMessage(
              `Se encontraron ${mapped.length} coincidencias. Elige una de la lista o haz clic en el mapa para fijar el pin.`
            );
          } else {
            setStatusMessage(
              'No se encontraron coincidencias en Google Places. Haz clic directo en el mapa o pega el enlace de Google Maps.'
            );
          }
        } catch {
          setStatusMessage(
            'No se pudo consultar Places API (New). Verifica que "Places API (New)" esté habilitada en Google Cloud o haz clic directo en el mapa.'
          );
        } finally {
          setSearching(false);
        }
        return;
      }

      // 3. Búsqueda gratuita con Nominatim (OpenStreetMap) en motor Leaflet
      setSearching(true);
      try {
        const queryWithCity = /rionegro|antioquia/i.test(raw)
          ? raw
          : `${raw}, Rionegro, Antioquia`;
        const params = new URLSearchParams({
          format: 'jsonv2',
          q: queryWithCity,
          limit: '5',
          countrycodes: 'co',
          viewbox: '-75.50,6.26,-75.25,6.05',
          'accept-language': 'es',
        });
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error('Error consultando el buscador de mapa');
        }
        const items = (await res.json()) as Array<{
          place_id: number;
          display_name: string;
          name?: string;
          lat: string;
          lon: string;
        }>;
        const mapped: SearchResultItem[] = items
          .map((item) => ({
            id: String(item.place_id),
            name: item.name || item.display_name.split(',')[0].trim(),
            address: item.display_name
              .split(',')
              .slice(0, 3)
              .map((s) => s.trim())
              .join(', '),
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
          }))
          .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng));

        setSearchResults(mapped);
        if (mapped.length === 0) {
          setStatusMessage(
            'Sin resultados en OpenStreetMap para ese nombre. Puedes ubicar la cancha en vista Satélite o pegar el enlace desde Google Maps.'
          );
        } else if (mapped.length === 1 && autoSelectSingle) {
          await handleSelectSearchResult(mapped[0]);
        } else {
          const first = mapped[0];
          if (
            !hasPickedLocationRef.current &&
            typeof first.lat === 'number' &&
            typeof first.lng === 'number'
          ) {
            updatePointOnActiveMap(first.lat, first.lng, 15, false);
          }
          setStatusMessage(
            `Se encontraron ${mapped.length} coincidencias. Elige una de la lista o haz clic en el mapa para fijar el pin.`
          );
        }
      } catch {
        setStatusMessage(
          'No se pudo consultar el buscador. Haz clic directo en el mapa o pega un enlace/coordenadas de Google Maps.'
        );
      } finally {
        setSearching(false);
      }
    },
    [handleSelectSearchResult, reverseGeocodeGoogle, reverseGeocodeLeaflet, updatePointOnActiveMap]
  );

  // Auto-search venue name when modal opens without existing coordinates
  useEffect(() => {
    if (!isOpen || engineReadyTick === 0 || autoSearchDoneRef.current) return;
    const isMapMounted =
      engineRef.current === 'google'
        ? Boolean(gMapRef.current)
        : Boolean(leafletMapRef.current);
    if (!isMapMounted) return;

    autoSearchDoneRef.current = true;
    const trimmedName = initialNameRef.current.trim();
    if (trimmedName && !hasInitialCoordsRef.current) {
      void runSearch(trimmedName, { autoSelectSingle: true });
    }
  }, [isOpen, engineReadyTick, runSearch]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(searchQuery, { autoSelectSingle: true });
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Este navegador no soporta geolocalización GPS.');
      return;
    }
    setLocatingGps(true);
    setStatusMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocatingGps(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        updatePointOnActiveMap(lat, lng, 17);
        setStatusMessage(
          `Ubicación GPS actual obtenida (±${Math.round(position.coords.accuracy)} m).`
        );
        if (engine === 'google') {
          reverseGeocodeGoogle(lat, lng);
        } else {
          void reverseGeocodeLeaflet(lat, lng);
        }
      },
      (err) => {
        setLocatingGps(false);
        setStatusMessage(
          err.code === err.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado por el navegador.'
            : 'No se pudo obtener tu posición GPS actual.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleConfirm = () => {
    if (!hasPickedLocation) return;
    onConfirm({
      lat: selectedLat,
      lng: selectedLng,
      suggestedName: suggestedName.trim() || undefined,
      suggestedAddress: suggestedAddress.trim() || undefined,
      applySuggestedName: Boolean(suggestedName.trim() && applySuggestedName),
      applySuggestedAddress: Boolean(suggestedAddress.trim() && applySuggestedAddress),
    });
    onClose();
  };

  if (!isOpen) return null;

  const googleMapsPreviewHref = buildGoogleMapsUrl(selectedLat, selectedLng);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar cancha en mapa"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="imer-solid-dark flex flex-wrap items-center justify-between gap-2 bg-[#16325C] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-5 w-5 text-[#EFC526] shrink-0" />
            <div>
              <h3 className="text-sm font-black">Seleccionar Ubicación de Cancha en Mapa</h3>
              <p className="text-[11px] text-blue-200">
                Haz clic en la cancha, arrastra el pin, busca por nombre o pega un enlace de Google Maps
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                engine === 'google'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'bg-white/15 text-blue-100 border border-white/25'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {engine === 'google' ? 'Google Maps Oficial' : 'Respaldo · Satélite / OSM'}
            </span>

            {env.hasGoogleMapsApiKey && !hasGoogleMapsAuthFailed() && (
              <button
                type="button"
                onClick={() => setEngine((prev) => (prev === 'google' ? 'leaflet' : 'google'))}
                className="rounded-lg bg-black/25 px-2.5 py-1 text-[11px] font-bold text-blue-100 hover:bg-black/45 cursor-pointer"
                title="Cambiar motor de mapa"
              >
                Usar {engine === 'google' ? 'Respaldo' : 'Google'}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-black/25 p-1.5 text-white hover:bg-black/45 cursor-pointer"
              aria-label="Cerrar selector de mapa"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Toolbar */}
        <div className="border-b border-slate-800 bg-slate-950/80 px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px] flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    suppressAutocompleteForRef.current = '';
                    setSearchQuery(e.target.value);
                  }}
                  placeholder="Buscar cancha/barrio o pegar link de Google Maps (ej. Estadio Alberto Grisales)..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16325C] hover:bg-blue-900 px-3.5 py-2 text-xs font-black text-white cursor-pointer shrink-0"
              >
                {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Buscar
              </button>
            </form>

            {/* Layer Toggle: Calles / Satélite */}
            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setMapStyle('streets')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  mapStyle === 'streets'
                    ? 'bg-[#009FE3] text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Mapa
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('satellite')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  mapStyle === 'satellite'
                    ? 'bg-[#009FE3] text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Satélite
              </button>
            </div>

            {/* Browser GPS */}
            <button
              type="button"
              onClick={handleUseCurrentGps}
              disabled={locatingGps}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600/15 hover:bg-emerald-600/25 px-3 py-2 text-[11px] font-extrabold text-emerald-300 cursor-pointer"
              title="Centrar en mi ubicación GPS actual"
            >
              {locatingGps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" />
              )}
              Mi GPS
            </button>
          </div>

          {/* Search results dropdown */}
          {searchResults.length > 0 && (
            <div className="max-h-36 overflow-auto rounded-xl border border-slate-700 bg-slate-900 divide-y divide-slate-800/60">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleSelectSearchResult(item)}
                  className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-slate-800 cursor-pointer"
                >
                  <div>
                    <p className="font-bold text-white">{item.name}</p>
                    <p className="text-[11px] text-slate-400">{item.address}</p>
                  </div>
                  <span className="font-mono text-[10px] text-sky-400 shrink-0">
                    {typeof item.lat === 'number' && typeof item.lng === 'number'
                      ? `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`
                      : 'Google Places'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {fallbackNotice && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
              {fallbackNotice}
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-300">
              <span>{statusMessage}</span>
              {hasPickedLocation && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${formatCoord(selectedLat)},${formatCoord(selectedLng)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline hover:opacity-80 shrink-0"
                >
                  Abrir en Google Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Interactive Map Canvas */}
        <div className="relative h-[340px] sm:h-[400px] w-full bg-slate-800">
          <div ref={mapContainerRef} className="h-full w-full rionegro-map-canvas" />

          {googleLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-900/80 text-xs font-bold text-white">
              <Loader2 className="h-6 w-6 animate-spin text-[#009FE3]" />
              <span>Cargando Google Maps...</span>
            </div>
          )}
        </div>

        {/* Footer with coordinates & confirm */}
        <div className="border-t border-slate-800 bg-slate-900 px-5 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {hasPickedLocation ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono font-bold text-white">
                    <MapPin className="h-3.5 w-3.5 text-[#C20E1A]" />
                    {formatCoord(selectedLat)}, {formatCoord(selectedLng)}
                  </span>

                  <a
                    href={googleMapsPreviewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
                  >
                    <Link2 className="h-3 w-3" />
                    Verificar en Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                  <MapPin className="h-3.5 w-3.5 text-[#C20E1A]" />
                  Haz clic en el mapa o elige un resultado para fijar el pin
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!hasPickedLocation}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs font-black text-white cursor-pointer"
              >
                <Check className="h-4 w-4" />
                Usar esta ubicación
              </button>
            </div>
          </div>

          {(suggestedName || suggestedAddress) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-[11px]">
              {suggestedName && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={applySuggestedName}
                    onChange={(e) => setApplySuggestedName(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                  <span>
                    Nombre detectado: <strong>{suggestedName}</strong>
                  </span>
                </label>
              )}
              {suggestedAddress && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={applySuggestedAddress}
                    onChange={(e) => setApplySuggestedAddress(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                  <span>
                    Dirección: <strong>{suggestedAddress}</strong>
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
