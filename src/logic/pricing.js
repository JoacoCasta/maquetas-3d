import { SITE_CONFIG } from '../config/siteConfig.js';

const ARS_FORMATTER = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

function roundToDecimals(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function roundArsToNearest(amount, step = 100) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(step, Math.round(amount / step) * step);
}

/**
 * Formatea un monto numérico en Pesos Argentinos (ARS).
 * Si el valor es nulo o inválido, devuelve 'A cotizar'.
 */
export function formatArs(amount) {
  if (amount === null || amount === undefined || amount === '') {
    return 'A cotizar';
  }
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return 'A cotizar';
  }
  return `${SITE_CONFIG.currencySymbol}${ARS_FORMATTER.format(Math.round(numeric))}`;
}

/**
 * Parsea una entrada de escala como '1:50', '50', '1/33', '33' o un número.
 * Devuelve el denominador numérico positivo o null si es inválido.
 */
export function parseScaleInput(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return Number.isInteger(value) ? value : roundToDecimals(value, 2);
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(?:1\s*[:/]\s*)?(\d+(?:[.,]\d+)?)$/);
  if (!match) return null;

  const normalized = match[1].replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  return Number.isInteger(parsed) ? parsed : roundToDecimals(parsed, 2);
}

/**
 * Convierte dimensiones reales en cm a milímetros impresos según el denominador de escala.
 * Fórmula: cm * 10 / scaleDenominator = mm
 */
export function computeScaledDimensionsMm(realDimensionsCm, scaleDenominator) {
  const scale = parseScaleInput(scaleDenominator);
  if (!realDimensionsCm || !scale) return null;

  const rawHeight = realDimensionsCm.height ?? realDimensionsCm.heightCm;
  const rawWidth = realDimensionsCm.width ?? realDimensionsCm.widthCm;
  const rawDepth = realDimensionsCm.depth ?? realDimensionsCm.depthCm;

  const toMm = (cm) => {
    const num = Number(cm);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return roundToDecimals((num * 10) / scale, 1);
  };

  return {
    heightMm: toMm(rawHeight),
    widthMm: toMm(rawWidth),
    depthMm: toMm(rawDepth),
  };
}

/**
 * Evalúa recomendaciones simples de tamaño según dimensiones resultantes en mm.
 */
export function getFdmAdvisory(dimensionsMm, _materialId = SITE_CONFIG.defaultMaterial) {
  const dims = dimensionsMm
    ? [dimensionsMm.heightMm, dimensionsMm.widthMm, dimensionsMm.depthMm].filter(
        (v) => Number.isFinite(v) && v > 0,
      )
    : [];

  if (dims.length === 0) {
    return {
      level: 'ok',
      message: 'Listo para imprimir en la escala elegida.',
    };
  }

  const minDim = Math.min(...dims);
  const maxDim = Math.max(...dims);
  const heightMm =
    Number.isFinite(dimensionsMm?.heightMm) && dimensionsMm.heightMm > 0
      ? dimensionsMm.heightMm
      : minDim;

  if (minDim < 2.5 || heightMm < 7) {
    return {
      level: 'warning',
      message: `En esta escala queda muy chiquito (${heightMm} mm de alto). Te recomendamos versión silueta o una escala un poco más grande.`,
    };
  }

  if (minDim < 4.5 || heightMm < 12) {
    return {
      level: 'caution',
      message: `Tamaño pequeño (${heightMm} mm de alto). Al recibir tu pedido te confirmamos los detalles antes de imprimir.`,
    };
  }

  if (maxDim > 210) {
    return {
      level: 'caution',
      message: `Pieza grande (${maxDim} mm). Coordinamos por WhatsApp si conviene imprimirla entera o en partes.`,
    };
  }

  return {
    level: 'ok',
    message: `Buen tamaño para maqueta (${heightMm} mm de alto). Sale con muy buena definición.`,
  };
}

/**
 * Calcula cotización orientativa de un producto de catálogo según escala, material,
 * modo de color y cantidad (con descuentos por volumen).
 */
export function calculateProductQuote({
  product,
  scaleDenominator,
  isCustomScale = false,
  materialId = SITE_CONFIG.defaultMaterial,
  colorModeId = SITE_CONFIG.defaultColorMode,
  quantity = 1,
} = {}) {
  const parsedScale =
    parseScaleInput(scaleDenominator) ??
    parseScaleInput(product?.referenceScale) ??
    SITE_CONFIG.defaultScale;

  const scaleEntry = SITE_CONFIG.scales.find((s) => s.value === parsedScale);
  const quoteOnly = Boolean(isCustomScale) || !scaleEntry;

  const dimensionsMm = computeScaledDimensionsMm(product?.realDimensionsCm, parsedScale);
  const fdmAdvisory = getFdmAdvisory(dimensionsMm, materialId);

  if (quoteOnly) {
    return {
      isQuoteOnly: true,
      unitPrice: null,
      subtotal: null,
      discountRate: 0,
      discountLabel: null,
      discountAmount: null,
      finalTotal: null,
      formattedUnit: 'A cotizar',
      formattedTotal: 'A cotizar',
      dimensionsMm,
      fdmAdvisory,
    };
  }

  const normalizedMatId = String(materialId || SITE_CONFIG.defaultMaterial)
    .trim()
    .toLowerCase();
  const materialEntry =
    SITE_CONFIG.materials.find(
      (m) => m.id.toLowerCase() === normalizedMatId || m.name.toLowerCase() === normalizedMatId,
    ) ?? SITE_CONFIG.materials[0];

  const normalizedColorId = String(colorModeId || SITE_CONFIG.defaultColorMode)
    .trim()
    .toLowerCase();
  const colorEntry =
    SITE_CONFIG.colorModes.find((c) => c.id.toLowerCase() === normalizedColorId) ??
    SITE_CONFIG.colorModes[0];

  const basePrice = Number(product?.basePriceArs) || 0;
  const rawUnit =
    basePrice * scaleEntry.multiplier * materialEntry.multiplier * colorEntry.multiplier;
  const unitPrice = roundArsToNearest(rawUnit, 100);

  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const subtotal = unitPrice * qty;

  const sortedTiers = [...SITE_CONFIG.volumeDiscounts].sort((a, b) => b.minQty - a.minQty);
  const discountTier = sortedTiers.find((tier) => qty >= tier.minQty) ?? null;

  const discountRate = discountTier ? discountTier.rate : 0;
  const discountLabel = discountTier ? discountTier.label : null;
  const discountAmount = discountRate > 0 ? Math.round(subtotal * discountRate) : 0;
  const finalTotal = subtotal - discountAmount;

  return {
    isQuoteOnly: false,
    unitPrice,
    subtotal,
    discountRate,
    discountLabel,
    discountAmount,
    finalTotal,
    formattedUnit: formatArs(unitPrice),
    formattedTotal: formatArs(finalTotal),
    dimensionsMm,
    fdmAdvisory,
  };
}

/**
 * Convierte una medida real en metros a milímetros en maqueta según la escala.
 */
export function convertRealToScaleMm(realMeters, scaleDenominator) {
  const meters = Number(realMeters);
  const scale = parseScaleInput(scaleDenominator);
  if (!Number.isFinite(meters) || meters < 0 || !scale) return null;
  return roundToDecimals((meters * 1000) / scale, 2);
}

/**
 * Convierte una medida de maqueta en milímetros a metros reales según la escala.
 */
export function convertScaleMmToRealMeters(modelMm, scaleDenominator) {
  const mm = Number(modelMm);
  const scale = parseScaleInput(scaleDenominator);
  if (!Number.isFinite(mm) || mm < 0 || !scale) return null;
  return roundToDecimals((mm * scale) / 1000, 3);
}
