const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_DATA_URL_LENGTH = 240_000;

export interface CompressedPortraitResult {
  dataUrl: string;
  sizeKb: number;
}

/**
 * Crops an athlete photo to a centered square and compresses it to JPEG in-browser
 * so it fits cleanly inside Firestore Player documents without Cloud Storage.
 */
export async function compressPortraitPhoto(
  file: File,
  options: { size?: number; quality?: number } = {}
): Promise<CompressedPortraitResult> {
  const mime = file.type.toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp)$/i.test(file.name);
  if ((mime && !ALLOWED_MIME_TYPES.has(mime)) || (!mime && !hasAllowedExt)) {
    throw new Error('La fotografía del deportista debe ser JPG, PNG o WebP.');
  }

  const targetSize = options.size ?? 240;
  const initialQuality = options.quality ?? 0.78;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!side || side <= 0) {
      throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
    }
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el compresor de imagen en el navegador.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL('image/jpeg', initialQuality);
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('La fotografía es demasiado pesada incluso tras comprimirla. Prueba otra imagen.');
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const approxBytes = Math.round((base64Part.length * 3) / 4);
    const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
