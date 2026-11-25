/* eslint-disable @typescript-eslint/no-explicit-any */

export interface GoogleMapsNamespace {
  maps: any;
}

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
    gm_authFailure?: () => void;
  }
}

let loadPromise: Promise<any> | null = null;
let authFailed = false;
const authFailureListeners = new Set<() => void>();

export function onGoogleMapsAuthFailure(listener: () => void): () => void {
  authFailureListeners.add(listener);
  if (authFailed) {
    listener();
  }
  return () => {
    authFailureListeners.delete(listener);
  };
}

export function hasGoogleMapsAuthFailed(): boolean {
  return authFailed;
}

export function loadGoogleMapsApi(apiKey: string): Promise<any> {
  if (!apiKey.trim()) {
    return Promise.reject(new Error('Google Maps API key no configurada'));
  }

  if (authFailed) {
    return Promise.reject(new Error('Google Maps API rechazó la autenticación de la clave'));
  }

  if (typeof window !== 'undefined' && window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise((resolve, reject) => {
    const prevAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      authFailed = true;
      loadPromise = null;
      if (typeof prevAuthFailure === 'function') {
        prevAuthFailure();
      }
      authFailureListeners.forEach((cb) => cb());
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-rionegro-gmaps="true"]'
    );
    if (existingScript) {
      existingScript.addEventListener('load', () => {
        if (window.google?.maps) {
          resolve(window.google.maps);
        } else {
          loadPromise = null;
          reject(new Error('Google Maps no quedó disponible tras cargar el script'));
        }
      });
      existingScript.addEventListener('error', () => {
        loadPromise = null;
        reject(new Error('No se pudo cargar Google Maps JavaScript API'));
      });
      return;
    }

    const script = document.createElement('script');
    script.dataset.rionegroGmaps = 'true';
    script.async = true;
    script.defer = true;
    const params = new URLSearchParams({
      key: apiKey.trim(),
      libraries: 'places',
      language: 'es',
      region: 'CO',
      v: 'weekly',
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;

    const timeoutId = window.setTimeout(() => {
      if (!window.google?.maps) {
        loadPromise = null;
        reject(new Error('Tiempo de espera agotado al cargar Google Maps'));
      }
    }, 10000);

    script.onload = () => {
      window.clearTimeout(timeoutId);
      if (authFailed) {
        loadPromise = null;
        reject(new Error('Error de autenticación en Google Maps API'));
        return;
      }
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        loadPromise = null;
        reject(new Error('Google Maps no se inicializó correctamente'));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timeoutId);
      loadPromise = null;
      reject(new Error('Error de red al cargar Google Maps'));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}
