const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_PORTRAIT_DATA_URL_LENGTH = 240_000;
const MAX_DOCUMENT_DATA_URL_LENGTH = 3_600_000; // ~2.7 MB binary, well within 10 MB total backend cap

export interface CompressedPortraitResult {
  dataUrl: string;
  sizeKb: number;
}

export interface CompressedDocumentResult {
  dataUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg';
  sizeKb: number;
  width: number;
  height: number;
}

function estimateDataUrlSizeKb(dataUrl: string): number {
  const base64Part = dataUrl.split(',')[1] || '';
  const approxBytes = Math.round((base64Part.length * 3) / 4);
  return Math.max(1, Math.round(approxBytes / 1024));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    el.src = src;
  });
}

async function withLoadedImage<T>(
  source: File | Blob | string,
  fn: (img: HTMLImageElement) => T | Promise<T>
): Promise<T> {
  if (typeof source === 'string') {
    const img = await loadImageElement(source);
    return fn(img);
  }
  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await loadImageElement(objectUrl);
    return await fn(img);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function validateImageFile(file: File, label: string): void {
  const mime = file.type.toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp)$/i.test(file.name);
  if ((mime && !ALLOWED_MIME_TYPES.has(mime)) || (!mime && !hasAllowedExt)) {
    throw new Error(`${label} debe ser una imagen JPG, PNG o WebP.`);
  }
}

function renderPortraitFromImage(
  img: HTMLImageElement,
  options: { size?: number; quality?: number } = {}
): CompressedPortraitResult {
  const targetSize = options.size ?? 240;
  const initialQuality = options.quality ?? 0.78;

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const side = Math.min(naturalW, naturalH);
  if (!side || side <= 0) {
    throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
  }
  const sx = Math.max(0, Math.floor((naturalW - side) / 2));
  const sy = Math.max(0, Math.floor((naturalH - side) / 2));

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
  if (dataUrl.length > MAX_PORTRAIT_DATA_URL_LENGTH) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.62);
  }
  if (dataUrl.length > MAX_PORTRAIT_DATA_URL_LENGTH) {
    throw new Error('La fotografía es demasiado pesada incluso tras comprimirla. Prueba otra imagen.');
  }

  return { dataUrl, sizeKb: estimateDataUrlSizeKb(dataUrl) };
}

/**
 * Crops an athlete photo to a centered square and compresses it to JPEG in-browser
 * so it fits cleanly inside Firestore Player documents without Cloud Storage.
 */
export async function compressPortraitPhoto(
  file: File,
  options: { size?: number; quality?: number } = {}
): Promise<CompressedPortraitResult> {
  validateImageFile(file, 'La fotografía del deportista');
  return withLoadedImage(file, (img) => renderPortraitFromImage(img, options));
}

/**
 * Compresses a portrait data URL (e.g. captured directly from live camera canvas)
 * with the same Firestore-safe dimensions and JPEG constraints.
 */
export async function compressPortraitDataUrl(
  dataUrl: string,
  options: { size?: number; quality?: number } = {}
): Promise<CompressedPortraitResult> {
  return withLoadedImage(dataUrl, (img) => renderPortraitFromImage(img, options));
}

/**
 * Compresses and optionally rotates a document image (TI, RC, CC, EPS/ADRES) to a sharp,
 * mobile-friendly JPEG (~200-500 KB) suitable for Gemini OCR and within backend limits.
 */
export async function compressDocumentImage(
  source: File | Blob | string,
  options: { maxDimension?: number; quality?: number; rotationDeg?: number } = {}
): Promise<CompressedDocumentResult> {
  if (source instanceof File) {
    validateImageFile(source, 'El documento');
  }

  const maxDimension = options.maxDimension ?? 1600;
  const initialQuality = options.quality ?? 0.86;
  const normalizedRot = (((options.rotationDeg ?? 0) % 360) + 360) % 360;
  const isQuarterTurn = normalizedRot === 90 || normalizedRot === 270;

  return withLoadedImage(source, (img) => {
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error('La imagen del documento no tiene dimensiones válidas.');
    }

    const rotatedW = isQuarterTurn ? naturalH : naturalW;
    const rotatedH = isQuarterTurn ? naturalW : naturalH;
    const longestSide = Math.max(rotatedW, rotatedH);
    const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;

    const outW = Math.max(1, Math.round(rotatedW * scale));
    const outH = Math.max(1, Math.round(rotatedH * scale));
    const drawW = Math.max(1, Math.round(naturalW * scale));
    const drawH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el procesador de documentos en el navegador.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    if (normalizedRot !== 0) {
      ctx.rotate((normalizedRot * Math.PI) / 180);
    }
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    let dataUrl = canvas.toDataURL('image/jpeg', initialQuality);
    if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    }
    if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    }

    const base64Data = dataUrl.split(',')[1] || '';
    return {
      dataUrl,
      base64Data,
      mimeType: 'image/jpeg',
      sizeKb: estimateDataUrlSizeKb(dataUrl),
      width: outW,
      height: outH,
    };
  });
}

/**
 * Rotates a captured image data URL 90 degrees clockwise in-browser.
 */
export async function rotateImageDataUrl90(dataUrl: string): Promise<string> {
  const res = await compressDocumentImage(dataUrl, {
    maxDimension: 1800,
    quality: 0.9,
    rotationDeg: 90,
  });
  return res.dataUrl;
}

/**
 * Merges front (anverso) and back (reverso) captures of an ID card (e.g. Colombian TI / CC)
 * vertically into a single crisp JPEG so both sides travel together in one IDENTITY slot
 * without exceeding the backend's 2-file limit.
 */
export async function mergeDocumentSides(
  frontDataUrl: string,
  backDataUrl: string,
  options: { maxWidth?: number; quality?: number } = {}
): Promise<CompressedDocumentResult> {
  const maxWidth = options.maxWidth ?? 1400;
  const initialQuality = options.quality ?? 0.85;

  const [frontImg, backImg] = await Promise.all([
    loadImageElement(frontDataUrl),
    loadImageElement(backDataUrl),
  ]);

  const fW = frontImg.naturalWidth || frontImg.width;
  const fH = frontImg.naturalHeight || frontImg.height;
  const bW = backImg.naturalWidth || backImg.width;
  const bH = backImg.naturalHeight || backImg.height;
  if (!fW || !fH || !bW || !bH) {
    throw new Error('No se pudieron combinar las dos caras del documento.');
  }

  const targetW = Math.min(maxWidth, Math.max(fW, bW));
  const padding = 20;
  const labelHeight = 32;
  const innerW = Math.max(200, targetW - padding * 2);

  const frontScale = Math.min(1, innerW / fW);
  const backScale = Math.min(1, innerW / bW);

  let drawFrontW = Math.round(fW * frontScale);
  let drawFrontH = Math.round(fH * frontScale);
  let drawBackW = Math.round(bW * backScale);
  let drawBackH = Math.round(bH * backScale);

  let canvasW = targetW;
  let canvasH =
    padding + labelHeight + drawFrontH + padding + labelHeight + drawBackH + padding;

  const MAX_COMBINED_HEIGHT = 2600;
  if (canvasH > MAX_COMBINED_HEIGHT) {
    const shrink = MAX_COMBINED_HEIGHT / canvasH;
    canvasW = Math.max(320, Math.round(canvasW * shrink));
    drawFrontW = Math.round(drawFrontW * shrink);
    drawFrontH = Math.round(drawFrontH * shrink);
    drawBackW = Math.round(drawBackW * shrink);
    drawBackH = Math.round(drawBackH * shrink);
    canvasH =
      padding + labelHeight + drawFrontH + padding + labelHeight + drawBackH + padding;
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo combinar el frente y el reverso del documento.');
  }

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.fillStyle = '#16325c';
  ctx.font = 'bold 15px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // Top section: Anverso (Frente)
  ctx.fillText('ANVERSO (FRENTE)', padding, padding + labelHeight / 2);
  const frontY = padding + labelHeight;
  const frontX = Math.round((canvasW - drawFrontW) / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(frontX, frontY, drawFrontW, drawFrontH);
  ctx.drawImage(frontImg, frontX, frontY, drawFrontW, drawFrontH);

  // Subtle divider
  const dividerY = frontY + drawFrontH + Math.round(padding / 2);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padding, dividerY);
  ctx.lineTo(canvasW - padding, dividerY);
  ctx.stroke();

  // Bottom section: Reverso (Respaldo)
  const backLabelY = frontY + drawFrontH + padding;
  ctx.fillStyle = '#16325c';
  ctx.fillText('REVERSO (RESPALDO)', padding, backLabelY + labelHeight / 2);
  const backY = backLabelY + labelHeight;
  const backX = Math.round((canvasW - drawBackW) / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(backX, backY, drawBackW, drawBackH);
  ctx.drawImage(backImg, backX, backY, drawBackW, drawBackH);

  let dataUrl = canvas.toDataURL('image/jpeg', initialQuality);
  if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  }
  if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.6);
  }

  const base64Data = dataUrl.split(',')[1] || '';
  return {
    dataUrl,
    base64Data,
    mimeType: 'image/jpeg',
    sizeKb: estimateDataUrlSizeKb(dataUrl),
    width: canvasW,
    height: canvasH,
  };
}
