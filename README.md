# rionegro-play-web

Frontend PWA oficial del piloto **Rionegro Play (Rio-innova 2026 — Reto Público 2 · Torneo IMER)** en **React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Firebase Web SDK + `vite-plugin-pwa`**.

* **Tablero público en tiempo real a costo \$0:** escucha mediante `onSnapshot` únicamente el Documento Agregado `pilot_torneos/{torneoId}/public_boards/{categoriaId}` (sin exponer documentos de identidad ni certificados EPS).
* **Inscripción IA + Ley 1581 (Habeas Data):** exige pre-autorización digital (`FIRMA_EN_PANTALLA`, `FIRMA_QR_MOVIL` o `WHATSAPP_24H`) antes de enviar documentos, con captura de cámara y compresión en cliente; todo pasa por `rionegro-play-api` (cero llamadas directas a Gemini desde el navegador).
* **Consola arbitral con soporte offline:** autenticación por roles (`ADMIN_IMER`, `OPERADOR`, `ARBITRO`) con desbloqueo offline en cancha, cola idempotente de eventos (`/api/matches/{matchId}/events/batch`) y cierre de acta con firma digital en `<canvas>`.
* **Rutas públicas por QR y WhatsApp bajo demanda:**
  * `/?verificar={carnetId}&h={hash}` — Verificación pública instantánea del carné QR.
  * `/?firmar={sessionId}&t={token}` — Firma móvil de autorización Habeas Data para acudientes.
  * Accesos `wa.me/...` dentro de la ventana gratuita de 24h (sin plantillas pagas).

---

## Ejecución local, verificación y build

Requisitos: **Node.js 20+**, **npm** y `rionegro-play-api` disponible en `VITE_API_BASE_URL` (por defecto `http://localhost:8080`).

```powershell
# 1. Instalar dependencias
npm install

# 2. Configurar variables locales si aún no existe .env
Copy-Item .env.example .env
# Editar .env con VITE_API_BASE_URL, configuración pública de Firebase y (opcional) Google Maps

# 3. Levantar servidor de desarrollo (http://localhost:5173 con proxy /api -> VITE_API_BASE_URL)
npm run dev
```

Verificación y compilación de producción:

```powershell
npm run typecheck   # Verificación estricta de tipos TypeScript (tsc --noEmit)
npm run build       # Build de producción + PWA en dist/
npm run preview     # Previsualización local del build de producción
```

* Si `VITE_GOOGLE_MAPS_API_KEY` se omite en `.env`, el selector de canchas GPS utiliza automáticamente **Leaflet** (OpenStreetMap + capa satelital).

---

## Despliegue en Firebase Hosting

1. Copia `.firebaserc.example` a `.firebaserc` (o pasa `--project <tu-firebase-project-id>` en el comando) sin subir credenciales privadas al repositorio.
2. Compila y despliega hosting + reglas de Firestore:

```powershell
npm run build
firebase deploy --only hosting,firestore:rules
```
