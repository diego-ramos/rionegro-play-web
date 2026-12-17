export type EventType =
  | 'GOL'
  | 'AMARILLA'
  | 'ROJA'
  | 'CAMBIO'
  | 'INICIO_TIEMPO'
  | 'ENTRETIEMPO'
  | 'FIN_PARTIDO'
  | 'REPORTE_FAIR_PLAY';

export type TeamSide = 'LOCAL' | 'VISITANTE';
export type UserRole = 'ADMIN_IMER' | 'OPERADOR' | 'ARBITRO';

export type DemoTabId =
  | 'tablero-publico'
  | 'inscripcion-ia'
  | 'carnet-qr'
  | 'consola-arbitro'
  | 'admin';

export type ThemeMode = 'imer-institucional' | 'estadio-dark';

export type HabeasDataMethod =
  | 'FIRMA_EN_PANTALLA'
  | 'FIRMA_QR_MOVIL'
  | 'WHATSAPP_24H';

export interface AuthSession {
  token: string;
  role: UserRole;
  displayName: string;
  expiresInSeconds?: number;
  expiresAtMs?: number;
}

export interface BackendVenue {
  id: string;
  nombre: string;
  direccion: string;
  lat: number;
  lng: number;
  googleMapsUrl: string;
}

export interface BackendTeam {
  id: string;
  nombre: string;
  barrio: string;
  colorPrimario: string;
  colorSecundario: string;
  categoriaId: string;
}

export interface BackendRosterPlayer {
  id: string;
  nombres: string;
  apellidos: string;
  clubId: string;
  clubNombre: string;
  categoriaId: string;
  dorsal: number;
  posicion: string;
  estadoDeportivo: string;
  motivoEstado: string;
}

export interface BackendPlayer {
  id: string;
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  sexo?: 'M' | 'F' | 'NB' | '' | null;
  edad: number;
  categoriaId: string;
  clubId: string;
  clubNombre: string;
  dorsal: number;
  posicion: string;
  epsEntidad: string;
  epsEstado: string;
  acudienteTipoDocumento?: string | null;
  acudienteNumeroDocumento?: string | null;
  acudienteNombre: string;
  acudienteTelefono: string;
  habeasDataAcceptedAtISO: string;
  habeasDataAcceptedBy: string;
  habeasDataMetodo?: HabeasDataMethod | string | null;
  habeasDataFirmaDataUrl?: string | null;
  habeasDataFirmaHash?: string | null;
  habeasDataWhatsappMessageId?: string | null;
  habeasDataWhatsappPhone?: string | null;
  habeasDataWhatsappConfirmedAtISO?: string | null;
  estadoDeportivo: string;
  motivoEstado: string;
  carnetHash: string;
  golesTorneo: number;
  tarjetasAmarillas: number;
  tarjetasRojas: number;
  fechaExpedicionISO: string;
  fotoDataUrl?: string | null;
}

export interface UpdatePlayerPayload {
  nombres?: string;
  apellidos?: string;
  tipoDocumento?: string;
  numeroDocumento?: string;
  fechaNacimiento?: string;
  sexo?: 'M' | 'F' | 'NB' | '' | null;
  categoriaId?: string;
  clubId?: string;
  dorsal?: number;
  posicion?: string;
  epsEntidad?: string;
  epsEstado?: string;
  acudienteTipoDocumento?: string | null;
  acudienteNumeroDocumento?: string | null;
  acudienteNombre?: string;
  acudienteTelefono?: string;
  estadoDeportivo?: 'HABILITADO' | 'SANCIONADO' | 'INHABILITADO';
  motivoEstado?: string;
  fotoDataUrl?: string | null;
}

export interface BackendMatchEvent {
  clientEventId: string;
  minuto: number;
  segundo: number;
  tipo: string;
  lado: string;
  jugadorId: string;
  jugadorNombre: string;
  dorsal: number;
  equipoId: string;
  equipoNombre: string;
  detalle?: string;
  clientTimestampISO: string;
  serverTimestampISO: string;
  hashCriptografico: string;
  registradoPor?: string;
}

export interface BackendActaVeeduria {
  firmada: boolean;
  fechaCierreISO: string;
  hashActa: string;
  comportamientoBarraLocal: number;
  comportamientoBarraVisitante: number;
  comportamientoCTLocal: number;
  comportamientoCTVisitante: number;
  arbitroPuntualidad: number;
  arbitroImparcialidad: number;
  arbitroTratoPedagogico: number;
  comentarioDelegados: string;
  observacionesArbitro: string;
  firmaDataUrl: string;
  firmaPlanilleroDataUrl?: string;
  firmanteArbitro: string;
  firmantePlanillero?: string;
  firmanteDelegadoLocal: string;
  firmanteDelegadoVisitante: string;
}

export interface BackendMatch {
  id: string;
  categoriaId: string;
  localTeamId: string;
  localTeamNombre: string;
  visitorTeamId: string;
  visitorTeamNombre: string;
  venueId: string;
  venueNombre: string;
  venueLat: number | null;
  venueLng: number | null;
  venueMapsUrl: string | null;
  scheduledAtISO: string;
  fechaTorneo: string;
  estado: string;
  minutoActual: number;
  segundoActual: number;
  golesLocal: number;
  golesVisitante: number;
  amarillasLocal: number;
  amarillasVisitante: number;
  rojasLocal: number;
  rojasVisitante: number;
  bonusFairPlayLocal: number;
  bonusFairPlayVisitante: number;
  arbitroNombre: string;
  veedorImer: string;
  eventos: BackendMatchEvent[];
  acta: BackendActaVeeduria | null;
}

export interface BackendStandingRow {
  pos: number;
  equipoId: string;
  equipo: string;
  barrio: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
  puntosFairPlay: number;
  enVivoAhora: boolean;
}

export interface BackendScorerRow {
  pos: number;
  jugadorId: string;
  jugador: string;
  dorsal: number;
  equipo: string;
  goles: number;
}

export interface BackendSanctionRow {
  carnetId: string;
  jugador: string;
  dorsal: number;
  equipo: string;
  estadoDeportivo: string;
  motivoEstado: string;
}

export interface BackendPublicMatchEvent {
  minuto: number;
  segundo: number;
  tipo: string;
  jugador: string;
  dorsal: number;
  equipo: string;
  detalle?: string;
}

export interface BackendPublicMatchSummary {
  matchId: string;
  fechaTorneo: string;
  scheduledAtISO: string;
  estado: string;
  minutoActual: number;
  venueNombre: string;
  venueLat: number | null;
  venueLng: number | null;
  venueMapsUrl: string | null;
  localTeamId: string;
  localTeamNombre: string;
  golesLocal: number;
  amarillasLocal: number;
  rojasLocal: number;
  visitorTeamId: string;
  visitorTeamNombre: string;
  golesVisitante: number;
  amarillasVisitante: number;
  rojasVisitante: number;
  arbitroNombre: string;
  actaFirmada: boolean;
  eventosRecientes: BackendPublicMatchEvent[];
}

export interface BackendPublicBoard {
  torneoId: string;
  categoriaId: string;
  ultimaActualizacionISO: string;
  partidosEnVivo: BackendPublicMatchSummary[];
  programacion: BackendPublicMatchSummary[];
  tablaPosiciones: BackendStandingRow[];
  rankingFairPlay: BackendStandingRow[];
  tablaGoleadores: BackendScorerRow[];
  sancionesVigentes: BackendSanctionRow[];
}

export interface BackendActaSummary {
  matchId: string;
  categoriaId: string;
  fechaTorneo: string;
  venueNombre: string;
  localTeamNombre: string;
  visitorTeamNombre: string;
  golesLocal: number;
  golesVisitante: number;
  arbitroNombre: string;
  acta: BackendActaVeeduria;
}

export interface PurgeResultResponse {
  ok: boolean;
  purgedAtISO: string;
  deletedPlayers: number;
  deletedMatches: number;
  deletedBoards: number;
  deletedPrivacyAcks: number;
}

export interface DocumentUploadItem {
  role: 'IDENTITY' | 'EPS' | 'COMBINED';
  mimeType: string;
  contentBase64: string;
  filename?: string;
}

export interface ScanGuardianIdResponse {
  documentoValido: boolean;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombres: string | null;
  apellidos: string | null;
  nombreCompleto: string | null;
  confianzaIA: number;
  modelUsed: string;
  alertas: string[];
}

export interface CreateConsentSessionPayload {
  channel?: 'FIRMA_QR_MOVIL' | 'WHATSAPP_24H';
  acudienteTipoDocumento: string;
  acudienteNumeroDocumento: string;
  acudienteNombre: string;
  deportistaResumen?: string;
}

export interface CreateConsentSessionResponse {
  sessionId: string;
  channel: string;
  token: string;
  signUrl: string;
  waCode: string;
  waCommandText: string;
  expiresAtISO: string;
}

export interface PublicConsentSessionResponse {
  sessionId: string;
  status: string;
  expired: boolean;
  acudienteTipoDocumento: string;
  acudienteNumeroDocumento: string;
  acudienteNombre: string;
  deportistaResumen?: string | null;
  expiresAtISO: string;
  signedAtISO?: string | null;
}

export interface SignConsentSessionResponse {
  ok: boolean;
  sessionId: string;
  status: string;
  signedAtISO: string;
  firmaHash: string;
}

export interface ConsentSessionStatusResponse {
  sessionId: string;
  channel?: string | null;
  waCode?: string | null;
  status: string;
  expired: boolean;
  signedAtISO?: string | null;
  firmaDataUrl?: string | null;
  firmaHash?: string | null;
  whatsappPhone?: string | null;
  whatsappMessageId?: string | null;
}

export interface PlayerConsentStatusResponse {
  carnetId: string;
  habeasDataMetodo?: string | null;
  habeasDataAcceptedAtISO?: string | null;
  habeasDataFirmaHash?: string | null;
  whatsappConfirmed: boolean;
  habeasDataWhatsappPhone?: string | null;
  habeasDataWhatsappMessageId?: string | null;
  habeasDataWhatsappConfirmedAtISO?: string | null;
}

export type ScannerTarget = 'GUARDIAN_ID' | 'IDENTITY' | 'EPS';

export type ScanJobStatus =
  | 'ARMED_FRONT'
  | 'PREVIEW_FRONT'
  | 'ARMED_BACK'
  | 'PREVIEW_BOTH'
  | 'READY_FOR_PC';

export type ScannerOperatorAction =
  | 'CAPTURE'
  | 'ARM_BACK'
  | 'RETAKE_FRONT'
  | 'RETAKE_BACK'
  | 'CANCEL';

export type ScannerDeviceAction =
  | 'ARM_BACK'
  | 'RETAKE_FRONT'
  | 'RETAKE_BACK'
  | 'COMMIT';

export interface CreateScannerStationResponse {
  stationId: string;
  stationCode: string;
  operatorSecret: string;
  pairToken: string;
  pairUrl: string;
  operatorName: string;
  expiresAtISO: string;
}

export interface PairScannerStationResponse {
  stationId: string;
  stationCode: string;
  operatorName: string;
  deviceToken: string;
  expiresAtISO: string;
}

export interface OperatorScannerJobView {
  jobId: string;
  target: ScannerTarget;
  label: string;
  status: ScanJobStatus;
  requestedShutterSeq: number;
  capturedShutterSeq: number;
  frameVersion: number;
  sidesCount: number;
  sizeKb: number | null;
  imageIncluded: boolean;
  imageDataUrl?: string | null;
  updatedAtISO: string;
}

export interface OperatorScannerStationStatus {
  stationId: string;
  stationCode: string;
  operatorName: string;
  paired: boolean;
  mobileOnline: boolean;
  pairedDeviceLabel?: string | null;
  pairedAtISO?: string | null;
  expiresAtISO: string;
  activeJob: OperatorScannerJobView | null;
}

export interface DeviceScannerJobView {
  jobId: string;
  target: ScannerTarget;
  label: string;
  status: ScanJobStatus;
  requestedShutterSeq: number;
  capturedShutterSeq: number;
  frameVersion: number;
  sidesCount: number;
  updatedAtISO: string;
}

export interface DeviceScannerPollResponse {
  stationId: string;
  stationCode: string;
  operatorName: string;
  expiresAtISO: string;
  activeJob: DeviceScannerJobView | null;
}

export interface ValidateInscriptionPayload {
  habeasDataAccepted: boolean;
  acudienteTipoDocumento?: string;
  acudienteNumeroDocumento?: string;
  acudienteNombre: string;
  acudienteTelefono: string;
  clubId: string;
  dorsalSugerido: number;
  posicion: string;
  files: DocumentUploadItem[];
  habeasDataMetodo?: HabeasDataMethod;
  habeasDataFirmaDataUrl?: string;
  consentSessionId?: string;
}

export interface ValidateInscriptionResponse {
  documentoValido: boolean;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombres: string | null;
  apellidos: string | null;
  fechaNacimiento: string | null;
  sexo?: 'M' | 'F' | 'NB' | null;
  edadCalculada: number;
  categoriaAsignada: string;
  epsDetectada: string | null;
  estadoAfiliacion: string;
  epsCoincideTitular: boolean | null;
  clubId: string;
  clubNombre: string;
  dorsalSugerido: number;
  posicion: string;
  acudienteTipoDocumento?: string | null;
  acudienteNumeroDocumento?: string | null;
  acudienteNombre: string;
  acudienteTelefono: string;
  confianzaIA: number;
  modelUsed: string;
  motivoRechazo: string | null;
  alertasAntifraude: string[];
}

export interface ApproveInscriptionPayload {
  habeasDataAccepted: boolean;
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  sexo?: 'M' | 'F' | 'NB' | '' | null;
  clubId: string;
  dorsal: number;
  posicion: string;
  epsDetectada: string;
  estadoAfiliacion: string;
  acudienteTipoDocumento?: string;
  acudienteNumeroDocumento?: string;
  acudienteNombre: string;
  acudienteTelefono: string;
  fotoDataUrl?: string | null;
  origenValidacion?: 'IA' | 'IA_EDITADA' | 'MANUAL';
  motivoManual?: string;
  habeasDataMetodo?: HabeasDataMethod;
  habeasDataFirmaDataUrl?: string;
  consentSessionId?: string;
}

export interface ApproveInscriptionResponse {
  ok: boolean;
  carnetId: string;
  carnetHash: string;
  verifyUrl: string;
  categoriaAsignada: string;
  estadoDeportivo: string;
  nombres: string;
  apellidos: string;
  clubNombre: string;
  dorsal: number;
  habeasDataMetodo?: HabeasDataMethod | string | null;
  habeasDataFirmaHash?: string | null;
  whatsappCarnetDispatched?: boolean;
}

export interface CarnetVerifyResponse {
  validSignature: boolean;
  carnetId: string;
  estadoDeportivo: string;
  motivoEstado: string;
  nombres: string | null;
  apellidos: string | null;
  club: string | null;
  dorsal: number;
  categoria: string | null;
  fechaExpedicion: string | null;
  fotoDataUrl?: string | null;
}

export interface OfflineQueuedEvent {
  clientEventId: string;
  matchId: string;
  minuto: number;
  segundo: number;
  tipo: EventType;
  lado: TeamSide;
  jugadorId: string;
  jugadorNombre: string;
  equipoNombre: string;
  detalle?: string;
  clientTimestampISO: string;
  hashPreview: string;
}

export interface WhatsAppChannelModalState {
  titulo: string;
  subtitulo: string;
  comandoSugerido: string;
  enlaceUrl?: string;
}

// Legacy / seed compatibility interfaces
export interface PlayerRosterItem {
  id: string;
  numero: number;
  nombre: string;
  posicion: string;
  golesBase: number;
}

export interface MatchEvent {
  id: string;
  minuto: number;
  segundo: number;
  tipo: EventType;
  jugador: string;
  jugadorNombreCorto: string;
  dorsal: number;
  equipoId: string;
  equipo: string;
  lado: TeamSide;
  timestampISO: string;
  hashCriptografico: string;
  sincronizado: boolean;
  detalle?: string;
}

export interface LiveTeamScore {
  id: string;
  nombre: string;
  barrio: string;
  colorPrimario: string;
  colorSecundario: string;
  goles: number;
  amarillas: number;
  rojas: number;
  bonusFairPlayActa: number;
  nomina: PlayerRosterItem[];
}

export interface ActaVeeduria {
  firmada: boolean;
  fechaCierreISO: string;
  hashActaPostgres: string;
  comportamientoBarraLocal: number;
  comportamientoBarraVisitante: number;
  comportamientoCTLocal: number;
  comportamientoCTVisitante: number;
  evaluacionArbitroPorDelegados: {
    puntualidad: number;
    imparcialidad: number;
    tratoPedagogico: number;
    comentarioDelegados: string;
  };
  observacionesArbitro: string;
  firmaDataUrl: string;
  firmaPlanilleroDataUrl?: string;
  firmanteArbitro: string;
  firmanteDelegadoLocal: string;
  firmanteDelegadoVisitante: string;
}

export interface LiveMatch {
  partidoId: string;
  cancha: string;
  fechaTorneo: string;
  estado: 'EN_JUEGO' | 'ENTRETIEMPO' | 'FINALIZADO';
  minutoActual: number;
  segundoActual: number;
  equipoLocal: LiveTeamScore;
  equipoVisitante: LiveTeamScore;
  arbitro: string;
  veedorImer: string;
  eventosRecientes: MatchEvent[];
  acta?: ActaVeeduria;
}

export interface BaseTeamRecord {
  equipoId: string;
  equipo: string;
  barrio: string;
  pjBase: number;
  pgBase: number;
  peBase: number;
  ppBase: number;
  gfBase: number;
  gcBase: number;
  puntosFairPlayBase: number;
  enVivoAhora?: boolean;
}

export interface ComputedStanding {
  pos: number;
  posAnterior: number;
  cambioPos: 'UP' | 'DOWN' | 'SAME';
  equipoId: string;
  equipo: string;
  barrio: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
  puntosFairPlay: number;
  amarillasPartido: number;
  rojasPartido: number;
  enVivoAhora: boolean;
}

export interface ComputedScorer {
  pos: number;
  posAnterior: number;
  cambioPos: 'UP' | 'DOWN' | 'SAME';
  jugador: string;
  dorsal: number;
  equipo: string;
  goles: number;
  golesHoy: number;
  enVivoAhora: boolean;
}

export interface AIValidationResult {
  documentoValido: boolean;
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  edadCalculada: number;
  categoriaAsignada: string;
  epsDetectada: string;
  estadoAfiliacion: 'ACTIVO' | 'SUSPENDIDO / MORA' | 'NO_REGISTRA';
  clubDestino: string;
  dorsalSugerido: number;
  acudienteNombre: string;
  acudienteTelefono: string;
  confianzaIA: number;
  hashCriptograficoQR: string;
  motivoRechazo?: string;
  alertasAntifraude: string[];
  fotoUrl: string;
}

export interface PlayerCarnet {
  id: string;
  numeroDocumento: string;
  tipoDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  sexo?: 'M' | 'F' | 'NB' | '' | null;
  edad: number;
  categoria: string;
  club: string;
  barrio: string;
  dorsal: number;
  posicion: string;
  eps: string;
  estadoEps: 'ACTIVO' | 'SUSPENDIDO';
  factorRh: string;
  estadoDeportivo: 'HABILITADO' | 'SANCIONADO' | 'BLOQUEADO_IA';
  motivoEstado: string;
  hashCriptograficoQR: string;
  fechaExpedicion: string;
  vigencia: string;
  fotoUrl: string;
  acudiente: string;
  telefonoAcudiente: string;
  golesTorneo: number;
  tarjetasAmarillas: number;
  tarjetasRojas: number;
}
