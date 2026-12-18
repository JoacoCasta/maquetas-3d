import { parseScaleInput } from './pricing.js';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra y ordena productos del catálogo según categoría, búsqueda, escala, material y criterio.
 */
export function filterAndSortProducts(
  products,
  { category = 'all', query = '', scale = 'all', material = 'all', sortBy = 'featured' } = {},
) {
  if (!Array.isArray(products)) return [];

  const normalizedCategory = String(category || 'all').trim().toLowerCase();
  const normalizedQuery = normalizeText(query);
  const queryTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
  const parsedScale =
    scale && String(scale).toLowerCase() !== 'all' ? parseScaleInput(scale) : null;
  const normalizedMaterial = String(material || 'all').trim().toLowerCase();

  const indexed = products
    .map((product, originalIndex) => ({ product, originalIndex }))
    .filter(({ product }) => {
      if (!product) return false;

      if (normalizedCategory && normalizedCategory !== 'all') {
        if (String(product.category || '').toLowerCase() !== normalizedCategory) {
          return false;
        }
      }

      if (parsedScale !== null) {
        const scales = Array.isArray(product.recommendedScales)
          ? product.recommendedScales.map((s) => Number(s))
          : [];
        const matchesScale =
          scales.includes(parsedScale) || Number(product.referenceScale) === parsedScale;
        if (!matchesScale) return false;
      }

      if (normalizedMaterial && normalizedMaterial !== 'all') {
        const materials = Array.isArray(product.recommendedMaterials)
          ? product.recommendedMaterials.map((m) => String(m).toLowerCase())
          : [];
        if (!materials.includes(normalizedMaterial)) return false;
      }

      if (queryTokens.length > 0) {
        const haystack = normalizeText(
          [
            product.sku,
            product.name,
            product.shortDesc,
            product.description,
            product.fdmNote,
            ...(Array.isArray(product.tags) ? product.tags : []),
            ...(Array.isArray(product.packContents) ? product.packContents : []),
          ]
            .filter(Boolean)
            .join(' '),
        );

        const matchesAllTokens = queryTokens.every((token) => haystack.includes(token));
        if (!matchesAllTokens) return false;
      }

      return true;
    });

  const normalizedSort = String(sortBy || 'featured').trim().toLowerCase();

  indexed.sort((a, b) => {
    const prodA = a.product;
    const prodB = b.product;

    if (normalizedSort === 'price-asc' || normalizedSort === 'precio-asc') {
      const diff = (Number(prodA.basePriceArs) || 0) - (Number(prodB.basePriceArs) || 0);
      return diff !== 0 ? diff : a.originalIndex - b.originalIndex;
    }

    if (normalizedSort === 'price-desc' || normalizedSort === 'precio-desc') {
      const diff = (Number(prodB.basePriceArs) || 0) - (Number(prodA.basePriceArs) || 0);
      return diff !== 0 ? diff : a.originalIndex - b.originalIndex;
    }

    if (normalizedSort === 'name-asc' || normalizedSort === 'nombre-asc') {
      return String(prodA.name || '').localeCompare(String(prodB.name || ''), 'es');
    }

    if (normalizedSort === 'sku-asc') {
      return String(prodA.sku || '').localeCompare(String(prodB.sku || ''), 'es');
    }

    // Por defecto ('featured' / 'destacados'): destacados primero, manteniendo orden original
    const featA = prodA.featured ? 1 : 0;
    const featB = prodB.featured ? 1 : 0;
    if (featA !== featB) return featB - featA;
    return a.originalIndex - b.originalIndex;
  });

  return indexed.map(({ product }) => product);
}
