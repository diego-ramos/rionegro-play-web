export type EventType =
  | 'GOL'
  | 'AMARILLA'
  | 'ROJA'
  | 'CAMBIO'
  | 'INICIO_TIEMPO'
  | 'FIN_PARTIDO'
  | 'REPORTE_FAIR_PLAY';

export type TeamSide = 'LOCAL' | 'VISITANTE';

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
  comportamientoBarraLocal: number; // 1 a 5
  comportamientoBarraVisitante: number; // 1 a 5
  comportamientoCTLocal: number; // 1 a 5
  comportamientoCTVisitante: number; // 1 a 5
  evaluacionArbitroPorDelegados: {
    puntualidad: number;
    imparcialidad: number;
    tratoPedagogico: number;
    comentarioDelegados: string;
  };
  observacionesArbitro: string;
  firmaDataUrl: string;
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

export interface WhatsAppMessagePreview {
  id: string;
  tipo: 'CARNET_APROBADO' | 'CIERRE_ACTA_PARTIDO' | 'ALERTA_GOL_EN_VIVO';
  titulo: string;
  destinatarioNombre: string;
  destinatarioTelefono: string;
  plantillaMeta: string;
  mensajeRenderizado: string;
  timestamp: string;
  payloadMetaCloudApi: Record<string, unknown>;
}

export type DemoTabId =
  | 'split-screen'
  | 'inscripcion-ia'
  | 'carnet-qr'
  | 'consola-arbitro'
  | 'tablero-publico';
