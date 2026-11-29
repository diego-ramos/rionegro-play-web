# Rionegro Play Web (`rionegro-play-web`) — Contexto y Mapa del Ecosistema

Frontend PWA oficial del piloto **Rionegro Play** (Programa *Rio-innova 2026* — Reto Público 2 · Torneo IMER).  
Stack: **React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Firebase Web SDK (`onSnapshot`) + `vite-plugin-pwa`**.

## 1. Mapa de los 4 Repositorios del Ecosistema

Workspace multi-root unificado: `C:\Antigravity_WorkSpaces\Rionegro_Play.code-workspace`.

| Servicio / Repo | Ruta local | Rol y frontera de Propiedad Intelectual |
| :--- | :--- | :--- |
| **`rionegro-play-web`** *(este repo)* | `C:\Rionegro_Play` | Frontend PWA del piloto IMER (Firebase Hosting). Contiene además la carpeta maestra `Docs/`. |
| **`rionegro-play-api`** | `C:\Rionegro_Play_Api` | Backend principal del piloto IMER (Java 25 + Spring Boot 4.0.6 + Firestore + Caffeine). Dueño exclusivo de las reglas del torneo. |
| **`digzu-whatsapp-gateway`** | `C:\Digzu_WhatsApp_Gateway` | **Core Privado Digzu (reutilizable / multi-app):** transporte Meta WhatsApp Cloud API, ventana 24h y cuotas. 0% lógica del IMER. |
| **`digzu-identity-reader`** | `C:\Digzu_Identity_Reader` | **Core Privado Digzu (reutilizable / stateless):** extracción IA de documento colombiano + EPS con Gemini Vision. 0% lógica del IMER. |

* **Documentación de referencia local (`Docs/`, en `.gitignore`):**
  * Arquitectura vigente y contratos: `Docs/ARQUITECTURA_PILOTO_RIONEGRO_PLAY.md`
  * Checklist legal/operativo y cierre de brechas: `Docs/CHECKLIST_ACUERDO_PILOTO_RIONEGRO_PLAY.md`
  * *(Nota: `Docs/RIONEGRO_PLAY_SPEC.md` es histórico de la primera demo MVP).*

## 2. Arquitectura y Flujos Clave del Frontend (`src/`)

* **Lectura pública en tiempo real a costo \$0:** `PublicBoardModule.tsx` y `firestoreClient.ts` escuchan mediante `onSnapshot` únicamente el **Documento Agregado** `pilot_torneos/{torneoId}/public_boards/{categoriaId}` (única ruta abierta en `firestore.rules`). Nunca expongas documentos de identidad ni EPS en vistas públicas.
* **Rutas especiales por Query Params (`App.tsx`):**
  * `/?verificar={carnetId}&h={hash}` → `CarnetVerifyView.tsx`: verificación pública instantánea del carné QR con cámara nativa del celular contra `GET /api/carnets/verify/{carnetId}`.
  * `/?firmar={sessionId}&t={token}` → `ConsentSignView.tsx`: vista móvil pública para que el acudiente firme la autorización Habeas Data escaneando un QR en mesa.
* **Roles y soporte Offline en cancha:**
  * Roles soportados (`UserRole` en `src/types/rionegroPlay.ts`): `ADMIN_IMER`, `OPERADOR`, `ARBITRO`.
  * `RoleLoginModal.tsx` + `apiClient.ts` autentican vía `POST /api/auth/login` (JWT) y guardan un hash local seguro para permitir **desbloqueo offline** (`verifyOfflineLogin`) cuando el árbitro u operador pierde señal en el escenario deportivo.
  * `RefereeConsoleModule.tsx` + `TournamentContext.tsx` encolan eventos offline con `clientEventId` (UUID) y sincronizan de forma idempotente vía `POST /api/matches/{matchId}/events/batch`; el cierre de acta (`close-acta`) soporta firma en `<canvas>` de árbitro y planillero.
* **Inscripción IA y Ley 1581 (`InscriptionAIModule.tsx` + `HabeasConsentSection.tsx`):**
  * **Regla estricta:** antes de enviar documentos de menores a `/api/inscriptions/validate`, debe completarse una sesión de pre-autorización Habeas Data (`FIRMA_EN_PANTALLA`, `FIRMA_QR_MOVIL` o `WHATSAPP_24H` con código `AUTORIZO RP-XXXXXX`).
  * Captura de cámara (`CameraCaptureModal.tsx`) y compresión en cliente (`src/utils/imageCompress.ts`) antes de subir archivos al backend.
  * Cero llamadas directas a Gemini desde el navegador; todo pasa por `rionegro-play-api`.

## 3. Comandos de Desarrollo y Verificación

```powershell
npm run dev        # Servidor local Vite
npm run typecheck  # Verificación estricta TypeScript (tsc --noEmit)
npm run build      # Build de producción (Vite + PWA)
```

## 4. Reglas de Seguridad y Sincronización

* **Prohibido leer, imprimir o versionar `.env`** o credenciales reales (usar `.env.example` como referencia de nombres `VITE_*`).
* Si modificas contratos REST o DTOs en `src/types/rionegroPlay.ts` o `src/services/apiClient.ts`, mantén sincronizados los DTOs equivalentes en `C:\Rionegro_Play_Api`.
* Mantén el canal WhatsApp estrictamente **bajo demanda (`wa.me/...` dentro de ventana de 24h)**, sin plantillas pagas.
