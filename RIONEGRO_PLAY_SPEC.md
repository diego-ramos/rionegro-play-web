# RIONEGRO PLAY — Especificación Técnica y Plan de Sprint (Demo Viernes)

**Proyecto:** Ecosistema en Tiempo Real para el Torneo IMER de Fútbol (Río-Innova 2026 - Reto 2)  
**Autor / Lead Engineer:** Diego Alberto Ramos Patarroyo (Propietario de Digzu)  
**Objetivo del Sprint:** Construir un **Prototipo Funcional Interactivo (MVP Demo)** para la presentación ante el comité evaluador este viernes, demostrando sincronización en `< 500ms`, validación documental con IA, carnetización QR, planilla arbitral con veeduría y notificación por WhatsApp Oficial (Meta Tech Provider).

---

## 1. Contexto para el Agente en Antigravity IDE

Este proyecto reutiliza y adapta patrones arquitectónicos ya probados en el ecosistema **Digzu**:
1. **Motor Real-Time (Base RollScore):** En lugar de calificar elementos técnicos de patinaje (RollArt), el motor procesa eventos de fútbol en vivo (`GOL`, `TARJETA_AMARILLA`, `TARJETA_ROJA`, `CAMBIO`, `INICIO_TIEMPO`, `FIN_PARTIDO`, `REPORTE_FAIR_PLAY`) y recalcula instantáneamente la tabla de posiciones y el ranking de Juego Limpio.
2. **Validador Documental IA (Base Extractor OC Cloud Run):** Microservicio en Python + FastAPI + Gemini API (`gemini-2.5-flash`) que recibe la imagen/PDF de una Tarjeta de Identidad y Certificado EPS, y devuelve un JSON estructurado validando la edad y asignando la categoría del IMER.
3. **Conector Oficial WhatsApp (Digzu Meta Tech Provider):** Disparo de plantillas/mensajes vía WhatsApp Cloud API cuando se aprueba un carné digital o cuando finaliza un partido.

---

## 2. Arquitectura del Sistema (Serverless & Costo $0 en Demo)

```
+-----------------------------------------------------------------------------------+
|                        FRONTEND UNIFICADO (React + Vite + Tailwind)               |
|                     Desplegado como PWA (Modo Demo / Multi-Vista)                 |
+-------------------+-------------------+-------------------+-----------------------+
| 1. Módulo Inscrip.| 2. Billetera /    | 3. Consola Árbitro| 4. Tablero Público    |
|    + Validador IA |    Carné QR       |    (Offline-First)|    IMER en Tiempo Real|
+---------+---------+---------+---------+---------+---------+-----------+-----------+
          |                   |                   |                     ^
          | REST (Multipart)  | Lectura / QR      | Escritura Eventos   | Listener Real-Time
          v                   v                   v                     | (< 500ms)
+---------+-------------------+-------------------+---------------------+-----------+
|                     CAPA DE DATOS Y SERVICIOS (GOOGLE CLOUD)                      |
|                                                                                   |
|  +-----------------------------+         +-------------------------------------+  |
|  | Cloud Run (Python/FastAPI)  |         | Firebase Firestore (Real-Time DB)   |  |
|  | - Endpoint: /api/validate-id|         | - Patrón "Documento Agregado"       |  |
|  |   (Gemini Flash Vision API) |         |   (1 lectura por cliente = Costo $0)|  |
|  | - Endpoint: /api/whatsapp   |         | - Persistencia Offline IndexedDB    |  |
|  |   (Meta Cloud API Webhook)  |         +------------------+------------------+  |
|  +--------------+--------------+                            |                     |
|                 |                                           v                     |
|                 |                        +------------------+------------------+  |
|                 +----------------------->| PostgreSQL (Neon Serverless)        |  |
|                                          | - Registro histórico inmutable      |  |
|                                          | - Actas arbitrales y veeduría       |  |
|                                          +-------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 3. Modelo de Datos Clave (Firestore + PostgreSQL)

### 3.1. Truco de Arquitectura en Firestore ("Documento Agregado" para Costo $0)
Para evitar que 3.000 padres de familia hagan múltiples lecturas al abrir la tabla de posiciones, toda la vista pública de una categoría lee **un único documento reactivo**:

**Ruta Firestore:** `torneos/imer_2026/categorias/sub_12_masculino`
```json
{
  "categoriaId": "sub_12_masculino",
  "nombre": "Categoría Sub-12 Masculino - Torneo IMER",
  "ultimaActualizacion": "2026-11-06T14:30:00Z",
  "partidosEnVivo": [
    {
      "partidoId": "match_101",
      "cancha": "Campo Santander - Rionegro",
      "estado": "EN_JUEGO",
      "minutoActual": 38,
      "equipoLocal": { "id": "eq_1", "nombre": "Leones Rionegro", "goles": 2, "amarillas": 1, "rojas": 0 },
      "equipoVisitante": { "id": "eq_2", "nombre": "Talentos San Antonio", "goles": 1, "amarillas": 0, "rojas": 0 },
      "arbitro": "Carlos Mario Gómez",
      "eventosRecientes": [
        { "minuto": 12, "tipo": "GOL", "jugador": "Matías Gómez (#10)", "equipo": "Leones Rionegro" },
        { "minuto": 25, "tipo": "AMARILLA", "jugador": "Samuel Ríos (#4)", "equipo": "Leones Rionegro" },
        { "minuto": 34, "tipo": "GOL", "jugador": "Juan José Pérez (#9)", "equipo": "Talentos San Antonio" }
      ]
    }
  ],
  "tablaPosiciones": [
    { "pos": 1, "equipo": "Leones Rionegro", "pj": 5, "pg": 4, "pe": 1, "pp": 0, "gf": 14, "gc": 4, "dg": 10, "pts": 13, "puntosFairPlay": 98 },
    { "pos": 2, "equipo": "Talentos San Antonio", "pj": 5, "pg": 3, "pe": 1, "pp": 1, "gf": 10, "gc": 6, "dg": 4, "pts": 10, "puntosFairPlay": 95 },
    { "pos": 3, "equipo": "Club Deportivo El Porvenir", "pj": 5, "pg": 3, "pe": 0, "pp": 2, "gf": 9, "gc": 7, "dg": 2, "pts": 9, "puntosFairPlay": 100 }
  ],
  "goleadores": [
    { "jugador": "Matías Gómez", "equipo": "Leones Rionegro", "goles": 8 },
    { "jugador": "Juan José Pérez", "equipo": "Talentos San Antonio", "goles": 6 }
  ]
}
```

### 3.2. Esquema de Salida del Validador IA (Gemini API)
El endpoint `/api/validate-inscription` procesa el documento del menor y retorna:
```json
{
  "documentoValido": true,
  "tipoDocumento": "TI",
  "numeroDocumento": "1036999888",
  "nombres": "MATÍAS",
  "apellidos": "GÓMEZ RESTREPO",
  "fechaNacimiento": "2014-05-14",
  "edadCalculada": 12,
  "categoriaAsignada": "Sub-12",
  "epsDetectada": "SURA EPS",
  "estadoAfiliacion": "ACTIVO",
  "confianzaIA": 0.98,
  "hashCriptograficoQR": "IMER-2026-1036999888-S12-VERIFIED"
}
```

---

## 4. Los 4 Módulos a Construir para la Demo del Viernes

Para que la presentación ante el jurado sea impactante y fluida, construiremos una **Aplicación Web Unificada con Conmutador de Rol en Vivo (Demo Mode Header)** que permita mostrar todo el flujo en una sola pantalla (o abrirla simultáneamente en el portátil y en el celular):

### Módulo 1: Inscripción Automatizada con IA ("Cero Papel")
* **UI:** Zona *Drag & Drop* (o captura desde cámara móvil) donde se sube una imagen de Tarjeta de Identidad / Certificado EPS (incluir botón *"Cargar Documento de Prueba"* para no depender de archivos externos en la demo).
* **Acción:** Llama al endpoint de Gemini API (con fallback instantáneo simulado si el internet del salón falla), muestra una animación de escaneo de visión artificial y rellena automáticamente el formulario de inscripción asignando la categoría `Sub-12`.
* **Cierre del flujo:** Al hacer clic en *"Aprobar e Inscribir"*, genera automáticamente el Carné Digital y dispara un mensaje de confirmación por WhatsApp (o muestra el toast con el payload enviado a Meta Cloud API).

### Módulo 2: Carné Digital con QR Criptográfico y Verificador en Cancha
* **UI:** Tarjeta digital con diseño oficial del IMER Rionegro (colores institucionales, foto del deportista, categoría, club, EPS, estado `HABILITADO - SIN SANCIONES` en verde pulsante y código QR dinámico).
* **Modo Escáner Arbitral:** Botón *"Simular Escaneo del Árbitro en Cancha"* que lee el QR y despliega en `< 1 segundo` la validación de identidad antifraude y habilitación para entrar al partido.

### Módulo 3: Consola Arbitral en Vivo (Offline-First) + Veeduría y Juego Limpio
* **UI Móvil para el Juez:**
  * Cronómetro del partido y marcador grande (`Leones Rionegro vs. Talentos San Antonio`).
  * Botones de un toque: `+ Gol Local`, `+ Gol Visitante`, `Tarjeta Amarilla`, `Tarjeta Roja`.
  * **Switch de "Simular Corte de Señal (Modo Offline)":** Demuestra que al apagar la red, el juez sigue registrando goles localmente (cola en `localStorage`/`IndexedDB` con timestamp) y al reactivar el switch se sincroniza de golpe con el servidor.
* **Modal de Cierre de Acta y Veeduría (Requisito Clave del Reto):**
  * Al presionar *"Finalizar Partido y Firmar Acta"*, abre el formulario rápido de **Trazabilidad y Paz Deportiva**:
    * Calificación de comportamiento de cuerpos técnicos y barras (impacta directamente la columna de *Puntos Fair Play* en la tabla general).
    * Vista de evaluación recíproca (los delegados califican el cumplimiento de protocolos del árbitro).
    * Firma digital con trazo en pantalla (`canvas`).

### Módulo 4: Tablero Público IMER en Tiempo Real (`< 500ms`) + WhatsApp
* **UI Ciudadana / Pantalla Gigante:**
  * Conectada mediante `onSnapshot` de Firestore al documento de la categoría.
  * **Efecto "Wow" para el Jurado:** Cuando en la Consola Arbitral (abierta en tu celular) presionas `+ Gol`, la pantalla del proyector ilumina el marcador en tiempo real (efecto flash verde de gol), narra el minuto en el feed en vivo y **reordena instantáneamente la Tabla de Posiciones y la Tabla de Goleadores** sin recargar el navegador.

---

## 5. Plan de Ejecución Día por Día en Antigravity (Lunes a Viernes)

### Fase 1: Esqueleto UI y Sincronización Real-Time (Martes)
- [ ] **Tarea 1.1:** Inicializar o crear ruta dedicada `/rionegro-play` en el proyecto React + Tailwind + Lucide Icons.
- [ ] **Tarea 1.2:** Configurar la barra superior de **"Control de Demo Río-Innova"** con 4 pestañas rápidas (`1. Inscripción IA`, `2. Carné QR`, `3. App Árbitro`, `4. Tablero Público en Vivo`) + vista de *"Pantalla Dividida (Árbitro + Público lado a lado)"* ideal para proyectar el viernes.
- [ ] **Tarea 1.3:** Conectar Firestore (`onSnapshot`) con el documento semilla `imer_2026` para que cualquier cambio en la consola arbitral actualice el Tablero Público y recalcule puntos (`+3` victoria, `+1` empate) y diferencia de gol en tiempo real.

### Fase 2: Validador IA y Carné QR (Miércoles)
- [ ] **Tarea 2.1:** Adaptar el endpoint Python/FastAPI (o integración directa con `@google/genai` desde el cliente para el MVP) con el prompt de extracción de Tarjeta de Identidad Colombiana y EPS.
- [ ] **Tarea 2.2:** Crear componente de Carné Digital IMER con generación real de QR (`qrcode.react`) y modal de verificación instantánea de jugador habilitado vs. jugador sancionado (mostrar ambos casos en la demo).

### Fase 3: Módulo de Veeduría Arbitral, Modo Offline y WhatsApp (Jueves)
- [ ] **Tarea 3.1:** Implementar el interruptor visual `Online / Offline (Cola Local)` en la consola arbitral con sello criptográfico SHA-256 simulado por evento.
- [ ] **Tarea 3.2:** Construir el modal de **Cierre de Acta, Firma Digital y Evaluación de Juego Limpio (Fair Play)**.
- [ ] **Tarea 3.3:** Conectar un botón de *"Enviar Carné y Resultado por WhatsApp Oficial"* al webhook de tu conector Meta en Digzu para que durante la presentación llegue el mensaje real a tu celular (o al de un jurado si te da su número).

### Fase 4: Pulido Visual y Guion de Demo (Viernes Mañana)
- [ ] **Tarea 4.1:** Cargar datos reales de barrios y clubes de Rionegro (*San Antonio, El Porvenir, Cuatro Esquinas, Barro Blanco, Alto del Medio*) y escenarios reales (*Estadio Alberto Grisales, Campo Santander, Cancha El Porvenir*).
- [ ] **Tarea 4.2:** Botón de *"Reset Demo"* en la esquina para devolver el marcador a `1 - 1` antes de empezar la presentación frente al jurado.

---

## 6. Prompt Inicial Sugerido para Antigravity IDE

> **Copia y pega esto en el chat de Antigravity para arrancar el código:**
>
> *"Lee el archivo `RIONEGRO_PLAY_SPEC.md`. Vamos a construir el MVP interactivo de 'Rionegro Play' para la presentación de este viernes. Empieza ejecutando la Fase 1 y Fase 2 en un módulo autocontenido de React + Tailwind + Lucide Icons. Incluye el modo 'Pantalla Dividida (Consola Arbitral + Tablero Público en Tiempo Real)' para que el jurado vea cómo al registrar un gol o tarjeta en la consola del árbitro se recalcula en menos de 500ms la tabla de posiciones, goleadores y ranking de Fair Play, además del módulo de Inscripción con IA, el Carné Digital con QR y el cierre de acta con evaluación arbitral."*