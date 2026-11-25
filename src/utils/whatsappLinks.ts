import { env } from '../config/env';

export function buildWhatsAppUrl(text: string): string {
  const phone = env.whatsappBotPhone || '573000000000';
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export const whatsappPresetLinks = {
  hola: () => buildWhatsAppUrl('Hola, quiero consultar información del piloto Rionegro Play'),
  tabla: () => buildWhatsAppUrl('TABLA'),
  partidoGps: () => buildWhatsAppUrl('PARTIDO GPS'),
  sanciones: () => buildWhatsAppUrl('SANCIONES'),
  carnet: (documento?: string) =>
    buildWhatsAppUrl(documento ? `CARNET ${documento}` : 'CARNET '),
};
