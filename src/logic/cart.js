import { SITE_CONFIG } from '../config/siteConfig.js';
import { calculateProductQuote, formatArs, parseScaleInput } from './pricing.js';

const CART_STORAGE_KEY = 'taller3d_quote_cart_v1';

const subscribers = new Set();

function cloneItem(item) {
  return {
    ...item,
    dimensionsMm: item.dimensionsMm ? { ...item.dimensionsMm } : null,
    realDimensionsCm: item.realDimensionsCm ? { ...item.realDimensionsCm } : null,
    fdmAdvisory: item.fdmAdvisory ? { ...item.fdmAdvisory } : null,
  };
}

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveMaterial(materialInput) {
  const target = String(materialInput || SITE_CONFIG.defaultMaterial)
    .trim()
    .toLowerCase();
  return (
    SITE_CONFIG.materials.find(
      (m) => m.id.toLowerCase() === target || m.name.toLowerCase() === target,
    ) ?? SITE_CONFIG.materials[0]
  );
}

function resolveColorMode(colorModeInput) {
  const target = String(colorModeInput || SITE_CONFIG.defaultColorMode)
    .trim()
    .toLowerCase();
  return (
    SITE_CONFIG.colorModes.find(
      (c) => c.id.toLowerCase() === target || c.name.toLowerCase() === target,
    ) ?? SITE_CONFIG.colorModes[0]
  );
}

function resolveSwatch(colorModeId, swatchIdInput, swatchNameInput) {
  if (colorModeId === 'multicolor') {
    return {
      swatchId: swatchIdInput || 'multicolor-coordinar',
      swatchName: swatchNameInput || 'Varios colores a coordinar',
    };
  }

  const target = String(swatchIdInput || swatchNameInput || SITE_CONFIG.defaultSwatch)
    .trim()
    .toLowerCase();
  const match =
    SITE_CONFIG.monocolorSwatches.find(
      (s) => s.id.toLowerCase() === target || s.name.toLowerCase() === target,
    ) ?? SITE_CONFIG.monocolorSwatches[0];

  return {
    swatchId: match.id,
    swatchName: swatchNameInput || match.name,
  };
}

function recomputeCatalogItem(item) {
  const quote = calculateProductQuote({
    product: {
      sku: item.sku,
      name: item.name,
      basePriceArs: item.basePriceArs,
      referenceScale: item.referenceScale,
      realDimensionsCm: item.realDimensionsCm,
    },
    scaleDenominator: item.scaleDenominator,
    isCustomScale: item.isCustomScale,
    materialId: item.materialId,
    colorModeId: item.colorModeId,
    quantity: item.quantity,
  });

  return {
    ...item,
    ...quote,
  };
}

function loadInitialCart() {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) =>
      item?.type === 'catalog' ? recomputeCatalogItem(item) : cloneItem(item),
    );
  } catch {
    return [];
  }
}

let cartItems = loadInitialCart();

function persistCart() {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
  } catch {
    // Ignorar errores de cuota o almacenamiento bloqueado
  }
}

function computeSummary(items) {
  let totalUnits = 0;
  let catalogCount = 0;
  let customCount = 0;
  let estimatedSubtotal = 0;
  let estimatedDiscountAmount = 0;
  let estimatedTotal = 0;
  let hasQuoteOnlyItems = false;

  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    totalUnits += qty;
    if (item.type === 'custom') {
      customCount += 1;
    } else {
      catalogCount += 1;
    }

    if (item.isQuoteOnly || item.finalTotal === null || item.finalTotal === undefined) {
      hasQuoteOnlyItems = true;
    } else {
      estimatedSubtotal += Number(item.subtotal) || 0;
      estimatedDiscountAmount += Number(item.discountAmount) || 0;
      estimatedTotal += Number(item.finalTotal) || 0;
    }
  }

  let formattedEstimatedTotal = formatArs(0);
  if (estimatedTotal > 0) {
    formattedEstimatedTotal = formatArs(estimatedTotal);
  } else if (hasQuoteOnlyItems) {
    formattedEstimatedTotal = 'A cotizar';
  }

  let formattedSummaryTotal = formattedEstimatedTotal;
  if (estimatedTotal > 0 && hasQuoteOnlyItems) {
    formattedSummaryTotal = `${formattedEstimatedTotal} + ítems a cotizar`;
  }

  return {
    itemCount: items.length,
    totalUnits,
    catalogCount,
    customCount,
    estimatedSubtotal,
    estimatedDiscountAmount,
    estimatedTotal,
    formattedEstimatedTotal,
    formattedSummaryTotal,
    hasQuoteOnlyItems,
    isEmpty: items.length === 0,
    hasPlaceholderContact: SITE_CONFIG.isPlaceholderContact,
  };
}

function notifySubscribers() {
  persistCart();
  const snapshot = getCart();
  const summary = getCartSummary();
  for (const fn of subscribers) {
    try {
      fn(snapshot, summary);
    } catch {
      // No interrumpir otros suscriptores si un listener falla
    }
  }
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Devuelve una copia del estado actual del carrito de cotización.
 */
export function getCart() {
  return cartItems.map(cloneItem);
}

/**
 * Suscribe un callback a cambios del carrito. Devuelve función para desuscribirse.
 */
export function subscribeCart(fn) {
  if (typeof fn !== 'function') {
    return () => {};
  }
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/**
 * Agrega un producto del catálogo al pedido (o suma cantidad si coincide configuración).
 */
export function addCatalogItem(payload = {}) {
  const product = payload.product || payload;
  if (!product || !product.sku) {
    throw new Error('addCatalogItem requiere un producto válido con sku.');
  }

  const parsedScale =
    parseScaleInput(payload.scaleDenominator ?? payload.scale) ??
    parseScaleInput(product.referenceScale) ??
    SITE_CONFIG.defaultScale;

  const isStandardScale = SITE_CONFIG.scales.some((s) => s.value === parsedScale);
  const isCustomScale = Boolean(payload.isCustomScale) || !isStandardScale;
  const scaleLabel =
    String(payload.scaleLabel || payload.customScaleLabel || '').trim() || `1:${parsedScale}`;

  const material = resolveMaterial(payload.materialId ?? payload.material);
  const colorMode = resolveColorMode(payload.colorModeId ?? payload.colorMode);
  const { swatchId, swatchName } = resolveSwatch(
    colorMode.id,
    payload.swatchId ?? payload.swatch,
    payload.swatchName,
  );

  const quantity = Math.max(1, Math.floor(Number(payload.quantity) || 1));
  const notes = String(payload.notes || '').trim();

  const itemKey = [
    product.sku,
    parsedScale,
    isCustomScale ? 'custom' : 'std',
    material.id,
    colorMode.id,
    swatchId,
    notes,
  ].join('__');

  const existingIndex = cartItems.findIndex(
    (entry) => entry.type === 'catalog' && entry.itemKey === itemKey,
  );

  if (existingIndex >= 0) {
    const updated = recomputeCatalogItem({
      ...cartItems[existingIndex],
      quantity: cartItems[existingIndex].quantity + quantity,
    });
    cartItems[existingIndex] = updated;
    notifySubscribers();
    return cloneItem(updated);
  }

  const newItem = recomputeCatalogItem({
    id: createId('cat'),
    itemKey,
    type: 'catalog',
    sku: product.sku,
    name: product.name,
    unitLabel: product.unitLabel || '',
    image: product.image || '',
    basePriceArs: Number(product.basePriceArs) || 0,
    referenceScale: product.referenceScale || SITE_CONFIG.defaultScale,
    realDimensionsCm: product.realDimensionsCm ? { ...product.realDimensionsCm } : null,
    scaleDenominator: parsedScale,
    scaleLabel,
    isCustomScale,
    materialId: material.id,
    materialName: material.name,
    colorModeId: colorMode.id,
    colorModeName: colorMode.name,
    swatchId,
    swatchName,
    quantity,
    notes,
  });

  cartItems = [...cartItems, newItem];
  notifySubscribers();
  return cloneItem(newItem);
}

/**
 * Agrega un pedido personalizado a medida (archivo, enlace STL/3MF o medidas).
 */
export function addCustomItem(payload = {}) {
  const title = String(payload.title || payload.name || 'Pieza personalizada a medida').trim();
  const modelUrl = String(payload.modelUrl || payload.url || payload.link || '').trim();
  const fileName = String(payload.fileName || payload.filename || '').trim();
  const rawScaleInput = String(
    payload.scaleInput || payload.scaleLabel || payload.scale || '',
  ).trim();
  const scaleDenominator = parseScaleInput(
    payload.scaleDenominator ?? payload.scaleInput ?? payload.scale,
  );
  const scaleLabel = scaleDenominator
    ? `1:${scaleDenominator}`
    : rawScaleInput || 'A definir según archivo';

  let dimensionsLabel = '';
  const dims = payload.targetDimensionsMm ?? payload.dimensionsMm ?? payload.dimensionsText;
  if (typeof dims === 'string') {
    dimensionsLabel = dims.trim();
  } else if (dims && typeof dims === 'object') {
    const parts = [dims.widthMm, dims.depthMm, dims.heightMm]
      .filter((v) => Number.isFinite(Number(v)) && Number(v) > 0)
      .map((v) => `${v}`);
    if (parts.length > 0) {
      dimensionsLabel = `${parts.join(' × ')} mm`;
    }
  }

  const material = resolveMaterial(payload.materialId ?? payload.material);
  const colorMode = resolveColorMode(payload.colorModeId ?? payload.colorMode);
  const { swatchId, swatchName } = resolveSwatch(
    colorMode.id,
    payload.swatchId ?? payload.swatch,
    payload.swatchName,
  );

  const quantity = Math.max(1, Math.floor(Number(payload.quantity) || 1));
  const deadline = String(
    payload.deadline || payload.deliveryDate || payload.fechaEntrega || '',
  ).trim();
  const notes = String(payload.notes || payload.comments || payload.observaciones || '').trim();

  const newItem = {
    id: createId('cust'),
    type: 'custom',
    sku: 'CUSTOM',
    name: title,
    modelUrl,
    fileName,
    scaleDenominator,
    scaleLabel,
    targetDimensionsMm: dimensionsLabel,
    materialId: material.id,
    materialName: material.name,
    colorModeId: colorMode.id,
    colorModeName: colorMode.name,
    swatchId,
    swatchName,
    quantity,
    deadline,
    notes,
    isQuoteOnly: true,
    unitPrice: null,
    subtotal: null,
    discountRate: 0,
    discountLabel: null,
    discountAmount: null,
    finalTotal: null,
    formattedUnit: 'A cotizar',
    formattedTotal: 'A cotizar',
    dimensionsMm: null,
    fdmAdvisory: null,
  };

  cartItems = [...cartItems, newItem];
  notifySubscribers();
  return cloneItem(newItem);
}

/**
 * Actualiza la cantidad de un ítem del carrito. Si qty <= 0 lo elimina.
 */
export function updateItemQuantity(id, qty) {
  const index = cartItems.findIndex((item) => item.id === id);
  if (index < 0) return null;

  const nextQty = Math.floor(Number(qty));
  if (!Number.isFinite(nextQty) || nextQty <= 0) {
    removeCartItem(id);
    return null;
  }

  const current = cartItems[index];
  const updated =
    current.type === 'catalog'
      ? recomputeCatalogItem({ ...current, quantity: nextQty })
      : { ...current, quantity: nextQty };

  cartItems[index] = updated;
  notifySubscribers();
  return cloneItem(updated);
}

/**
 * Elimina un ítem por ID.
 */
export function removeCartItem(id) {
  const before = cartItems.length;
  cartItems = cartItems.filter((item) => item.id !== id);
  if (cartItems.length !== before) {
    notifySubscribers();
    return true;
  }
  return false;
}

/**
 * Vacía todo el carrito de cotización.
 */
export function clearCart() {
  cartItems = [];
  notifySubscribers();
}

/**
 * Devuelve resumen numérico y banderas de estado del pedido actual.
 */
export function getCartSummary() {
  return computeSummary(cartItems);
}

function formatDimensionsInline(dimensionsMm) {
  if (!dimensionsMm) return '';
  const { widthMm, depthMm, heightMm } = dimensionsMm;
  const values = [widthMm, depthMm, heightMm].filter((v) => Number.isFinite(v) && v > 0);
  if (values.length === 0) return '';
  return `${widthMm || '-'} × ${depthMm || '-'} × ${heightMm || '-'} mm`;
}

/**
 * Arma el mensaje estructurado para enviar por WhatsApp al taller.
 * Incluye explícitamente el código [SKU] en cada pieza de catálogo y detalle completo en personalizados.
 */
export function buildWhatsAppMessage(customerInfo = {}) {
  const summary = getCartSummary();
  const lines = [
    `Hola! Te paso mi pedido de piezas a escala para ${SITE_CONFIG.brandName}:`,
  ];

  const customerName = String(customerInfo?.name || customerInfo?.nombre || '').trim();
  const faculty = String(
    customerInfo?.faculty || customerInfo?.facultad || customerInfo?.career || '',
  ).trim();
  const deadline = String(
    customerInfo?.deadline || customerInfo?.fechaEntrega || '',
  ).trim();
  const deliveryMethod = String(
    customerInfo?.deliveryMethod || customerInfo?.modalidad || '',
  ).trim();
  const generalNotes = String(
    customerInfo?.notes || customerInfo?.observaciones || '',
  ).trim();

  if (customerName || faculty || deadline || deliveryMethod) {
    lines.push('');
    lines.push('*Datos del pedido:*');
    if (customerName) lines.push(`• Nombre: ${customerName}`);
    if (faculty) lines.push(`• Facultad / Estudio: ${faculty}`);
    if (deadline) lines.push(`• Fecha objetivo de entrega: ${deadline}`);
    if (deliveryMethod) lines.push(`• Modalidad: ${deliveryMethod}`);
  }

  if (cartItems.length === 0) {
    lines.push('');
    lines.push('Quiero consultar por disponibilidad y cotización de piezas a escala.');
  } else {
    lines.push('');
    lines.push(`*Detalle de piezas (${summary.totalUnits} uds. en ${summary.itemCount} ítems):*`);

    cartItems.forEach((item, index) => {
      const idx = index + 1;
      if (item.type === 'catalog') {
        const dimsText = formatDimensionsInline(item.dimensionsMm);
        const scaleText = item.isCustomScale
          ? `${item.scaleLabel} (escala especial — a cotizar)`
          : dimsText
            ? `${item.scaleLabel} (${dimsText})`
            : item.scaleLabel;

        lines.push(`${idx}. [${item.sku}] ${item.name}`);
        lines.push(`   • Escala: ${scaleText}`);
        lines.push(
          `   • Material y color: ${item.materialName} | ${item.colorModeName} (${item.swatchName})`,
        );

        const discountInfo = item.discountLabel ? ` — ${item.discountLabel}` : '';
        lines.push(`   • Cantidad: ${item.quantity} u.${discountInfo}`);

        if (item.isQuoteOnly) {
          lines.push('   • Precio: A cotizar por escala especial');
        } else {
          lines.push(
            `   • Precio orientativo: ${item.formattedUnit} c/u → Total: ${item.formattedTotal}`,
          );
        }
        if (item.notes) {
          lines.push(`   • Notas: ${item.notes}`);
        }
      } else {
        lines.push(`${idx}. [PERSONALIZADO] ${item.name}`);
        const sourceDetail = item.modelUrl
          ? `Link: ${item.modelUrl}`
          : item.fileName
            ? `Archivo adjunto: ${item.fileName}`
            : 'Referencia por medidas / archivo a enviar por chat';
        lines.push(`   • Modelo / Archivo: ${sourceDetail}`);

        const scaleAndSize = [
          item.scaleLabel ? `Escala ${item.scaleLabel}` : '',
          item.targetDimensionsMm ? `Medidas: ${item.targetDimensionsMm}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        lines.push(`   • Escala y dimensiones: ${scaleAndSize || 'A definir'}`);
        lines.push(
          `   • Material y color: ${item.materialName} | ${item.colorModeName} (${item.swatchName})`,
        );
        lines.push(`   • Cantidad: ${item.quantity} u.`);
        if (item.deadline) {
          lines.push(`   • Fecha límite: ${item.deadline}`);
        }
        if (item.notes) {
          lines.push(`   • Notas: ${item.notes}`);
        }
        lines.push('   • Precio: A cotizar');
      }
    });
  }

  if (generalNotes) {
    lines.push('');
    lines.push(`*Comentarios generales:* ${generalNotes}`);
  }

  if (cartItems.length > 0) {
    lines.push('');
    if (summary.estimatedTotal > 0) {
      lines.push(`*Subtotal orientativo catálogo:* ${summary.formattedEstimatedTotal}`);
    }
    if (summary.hasQuoteOnlyItems) {
      lines.push('*Incluye ítems personalizados o en escala especial a cotizar.*');
    }
    lines.push('Precios orientativos en ARS sujetos a confirmación por WhatsApp.');
  }

  return lines.join('\n');
}

/**
 * Construye el enlace wa.me listo para abrir WhatsApp con el mensaje prearmado.
 */
export function buildWhatsAppUrl(customerInfo = {}) {
  const digits = String(SITE_CONFIG.whatsappNumber || '').replace(/\D/g, '');
  const text = encodeURIComponent(buildWhatsAppMessage(customerInfo));
  return `https://wa.me/${digits}?text=${text}`;
}
