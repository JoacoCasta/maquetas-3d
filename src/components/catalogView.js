import { SITE_CONFIG } from '../config/siteConfig.js';
import { calculateProductQuote } from '../logic/pricing.js';
import { filterAndSortProducts } from '../logic/filters.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCategoryCount(products, categoryId) {
  if (categoryId === 'all') return products.length;
  return products.filter((p) => String(p?.category || '').toLowerCase() === categoryId).length;
}

export function mountCatalogView({
  container,
  products = [],
  onSelectProduct = () => {},
  onQuickAdd = () => {},
} = {}) {
  if (!container) {
    throw new Error('mountCatalogView requiere un elemento container válido.');
  }

  let allProducts = Array.isArray(products) ? [...products] : [];

  const state = {
    category: 'all',
    query: '',
    scale: 'all',
  };

  const cardCache = new Map();
  let gridEl = null;
  let emptyStateEl = null;
  let isShowingEmpty = false;
  let lastRenderedSkus = [];

  function getActiveScaleForProduct(product) {
    if (state.scale !== 'all') {
      const numericScale = Number(state.scale);
      if (Number.isFinite(numericScale) && numericScale > 0) {
        return numericScale;
      }
    }
    return Number(product?.referenceScale) || SITE_CONFIG.defaultScale;
  }

  function isFiltered() {
    return (
      state.category !== 'all' ||
      state.query.trim() !== '' ||
      state.scale !== 'all'
    );
  }

  function getProductQuote(product) {
    const activeScale = getActiveScaleForProduct(product);
    const quote = calculateProductQuote({
      product,
      scaleDenominator: activeScale,
      isCustomScale: false,
      materialId: SITE_CONFIG.defaultMaterial,
      colorModeId: SITE_CONFIG.defaultColorMode,
      quantity: 1,
    });
    return { activeScale, quote };
  }

  function getVisibleProducts() {
    return filterAndSortProducts(allProducts, {
      category: state.category,
      query: state.query,
      scale: state.scale,
      material: 'all',
      sortBy: 'featured',
    });
  }

  function renderCategoryTabs() {
    return SITE_CONFIG.categories
      .map((cat) => {
        const isActive = state.category === cat.id;
        const count = getCategoryCount(allProducts, cat.id);
        return `
          <button
            type="button"
            class="category-tab${isActive ? ' is-active' : ''}"
            data-category="${escapeHtml(cat.id)}"
            aria-pressed="${isActive ? 'true' : 'false'}"
          >
            <span>${escapeHtml(cat.label)}</span>
            <span class="category-tab__count">${count}</span>
          </button>
        `;
      })
      .join('');
  }

  function updateCategoryTabsInPlace(tabsEl) {
    if (!tabsEl) return;
    tabsEl.querySelectorAll('.category-tab[data-category]').forEach((btn) => {
      const catId = btn.getAttribute('data-category') || 'all';
      const isActive = state.category === catId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      const countEl = btn.querySelector('.category-tab__count');
      if (countEl) {
        countEl.textContent = String(getCategoryCount(allProducts, catId));
      }
    });
  }

  function renderScaleOptions() {
    const standardOptions = SITE_CONFIG.scales
      .map(
        (scale) => `
          <option value="${escapeHtml(scale.value)}">
            ${escapeHtml(scale.label)} — ${escapeHtml(scale.tag)}
          </option>
        `,
      )
      .join('');

    return `
      <option value="all">Todas (precio ref. 1:50)</option>
      ${standardOptions}
    `;
  }

  function renderShell() {
    container.classList.add('section');
    const needsContainerWrap = !container.classList.contains('container');
    const innerHtml = `
      <div class="section-header">
        <span class="section-eyebrow">Catálogo a escala</span>
        <h2 class="section-title">Elegí tus piezas</h2>
        <p class="section-subtitle">
          Precios orientativos en pesos según escala. ¿Necesitás una escala rara como 1:33 o 1:150?
          La podés elegir dentro de cada pieza.
        </p>
      </div>

      <div class="catalog-controls">
        <div class="category-tabs" role="group" aria-label="Filtrar por categoría" data-role="category-tabs">
          ${renderCategoryTabs()}
        </div>

        <div class="filter-bar filter-bar--simple">
          <div class="field search-box">
            <label class="field__label" for="catalog-search">Buscar</label>
            <input
              id="catalog-search"
              type="search"
              class="field__input"
              placeholder="Buscar silla, persona, árbol..."
              autocomplete="off"
              value="${escapeHtml(state.query)}"
            />
          </div>

          <div class="field">
            <label class="field__label" for="catalog-scale-filter">Ver precios en escala</label>
            <select id="catalog-scale-filter" class="field__select">
              ${renderScaleOptions()}
            </select>
          </div>
        </div>
      </div>

      <div class="catalog-status" data-role="catalog-status" aria-live="polite"></div>
      <div data-role="catalog-results"></div>
    `;

    container.innerHTML = needsContainerWrap
      ? `<div class="container">${innerHtml}</div>`
      : innerHtml;

    gridEl = document.createElement('div');
    gridEl.className = 'catalog-grid';

    emptyStateEl = document.createElement('div');
    emptyStateEl.className = 'empty-state';
    emptyStateEl.innerHTML = `
      <h3>No encontramos piezas con esa búsqueda</h3>
      <p>
        Probá limpiar la búsqueda o elegir otra categoría. Si buscás algo puntual o en otra escala, podés pedirlo en la sección de abajo.
      </p>
      <button type="button" class="btn btn--secondary btn--sm" data-action="reset-filters">
        Ver todo el catálogo
      </button>
    `;
  }

  function getProductStaticSignature(product) {
    return [
      product.sku,
      product.name,
      product.category,
      product.unitLabel,
      product.shortDesc,
      product.image,
      product.referenceScale,
      product.basePriceArs,
    ].join('|');
  }

  function createCardEntry(product) {
    const badgeHtml =
      product.category === 'packs'
        ? `<span class="product-card__badge badge badge--accent">Pack</span>`
        : '';

    const cardEl = document.createElement('article');
    cardEl.className = 'product-card';
    cardEl.setAttribute('data-sku', String(product.sku ?? ''));

    cardEl.innerHTML = `
      <div
        class="product-card__media"
        data-action="configure"
        data-sku="${escapeHtml(product.sku)}"
        role="button"
        tabindex="0"
        aria-label="Elegir escala para ${escapeHtml(product.name)}"
        style="cursor: pointer;"
      >
        <img
          src="${escapeHtml(product.image)}"
          alt="${escapeHtml(product.name)}"
          loading="eager"
          decoding="async"
        />
        <div
          class="product-card__fallback"
          data-role="media-fallback"
          hidden
          style="width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.45rem; padding: 1.25rem; text-align: center; color: var(--ink-secondary); background-color: var(--bg-stone);"
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linejoin="round"
            />
            <path
              d="M12 12L20 7.25M12 12L4 7.25M12 12V21.25"
              stroke="currentColor"
              stroke-width="1.35"
              stroke-linejoin="round"
            />
          </svg>
          <span class="mono" style="font-size: 0.74rem;">${escapeHtml(product.sku)}</span>
        </div>
        <span class="product-card__sku mono">${escapeHtml(product.sku)}</span>
        ${badgeHtml}
      </div>

      <div class="product-card__body">
        <div class="product-card__top">
          <h3
            class="product-card__title"
            data-action="configure"
            data-sku="${escapeHtml(product.sku)}"
            style="cursor: pointer;"
          >${escapeHtml(product.name)}</h3>
          <p class="product-card__unit">${escapeHtml(product.unitLabel)}</p>
        </div>

        <p class="product-card__desc">${escapeHtml(product.shortDesc)}</p>
      </div>

      <div class="product-card__footer">
        <div>
          <div class="product-card__price" data-role="card-price"></div>
          <div class="product-card__price-note" data-role="card-price-note"></div>
        </div>

        <div class="product-card__actions">
          <button
            type="button"
            class="btn btn--primary btn--sm"
            data-action="configure"
            data-sku="${escapeHtml(product.sku)}"
          >
            Elegir escala
          </button>
          <button
            type="button"
            class="btn btn--secondary btn--sm"
            data-action="quick-add"
            data-sku="${escapeHtml(product.sku)}"
          >
            + Sumar
          </button>
        </div>
      </div>
    `;

    const imgEl = cardEl.querySelector('img');
    const fallbackEl = cardEl.querySelector('[data-role="media-fallback"]');
    const priceEl = cardEl.querySelector('[data-role="card-price"]');
    const priceNoteEl = cardEl.querySelector('[data-role="card-price-note"]');

    if (imgEl && fallbackEl) {
      imgEl.addEventListener('error', () => {
        imgEl.hidden = true;
        fallbackEl.hidden = false;
      });
      imgEl.addEventListener('load', () => {
        imgEl.hidden = false;
        fallbackEl.hidden = true;
      });
    }

    return {
      cardEl,
      imgEl,
      fallbackEl,
      priceEl,
      priceNoteEl,
      staticSignature: getProductStaticSignature(product),
      lastPriceText: null,
      lastPriceNote: null,
    };
  }

  function getOrUpdateCardElement(product) {
    let entry = cardCache.get(product.sku);
    const nextSignature = getProductStaticSignature(product);

    if (!entry || entry.staticSignature !== nextSignature) {
      entry = createCardEntry(product);
      cardCache.set(product.sku, entry);
    }

    const { activeScale, quote } = getProductQuote(product);
    const nextPriceText = quote.formattedUnit;
    const nextPriceNote = `Escala 1:${activeScale}`;

    if (entry.priceEl && entry.lastPriceText !== nextPriceText) {
      entry.priceEl.textContent = nextPriceText;
      entry.lastPriceText = nextPriceText;
    }

    if (entry.priceNoteEl && entry.lastPriceNote !== nextPriceNote) {
      entry.priceNoteEl.textContent = nextPriceNote;
      entry.lastPriceNote = nextPriceNote;
    }

    return entry.cardEl;
  }

  function reconcileGridChildren(nextCards) {
    const nextSet = new Set(nextCards);
    const currentChildren = Array.from(gridEl.children);

    currentChildren.forEach((child) => {
      if (!nextSet.has(child)) {
        gridEl.removeChild(child);
      }
    });

    nextCards.forEach((cardEl, index) => {
      const currentAtIndex = gridEl.children[index] || null;
      if (currentAtIndex !== cardEl) {
        gridEl.insertBefore(cardEl, currentAtIndex);
      }
    });
  }

  function renderResults() {
    const tabsEl = container.querySelector('[data-role="category-tabs"]');
    const statusEl = container.querySelector('[data-role="catalog-status"]');
    const resultsEl = container.querySelector('[data-role="catalog-results"]');
    if (!tabsEl || !statusEl || !resultsEl || !gridEl || !emptyStateEl) return;

    updateCategoryTabsInPlace(tabsEl);

    const visible = getVisibleProducts();
    const totalCount = allProducts.length;
    const scaleIndicator =
      state.scale !== 'all'
        ? `Precios en escala 1:${state.scale}`
        : 'Precios en escala de referencia';

    statusEl.innerHTML = `
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem;">
        <span>Mostrando <strong>${visible.length}</strong> de <strong>${totalCount}</strong> piezas</span>
        <span class="badge badge--mono">${escapeHtml(scaleIndicator)}</span>
      </div>
      ${
        isFiltered()
          ? `<button type="button" class="btn btn--ghost btn--sm" data-action="reset-filters">Limpiar filtros</button>`
          : ''
      }
    `;

    if (visible.length === 0) {
      if (!isShowingEmpty || emptyStateEl.parentElement !== resultsEl) {
        resultsEl.innerHTML = '';
        resultsEl.appendChild(emptyStateEl);
        isShowingEmpty = true;
        lastRenderedSkus = [];
      }
      return;
    }

    const nextSkus = visible.map((p) => p.sku);
    const nextCards = visible.map((p) => getOrUpdateCardElement(p));

    if (isShowingEmpty || gridEl.parentElement !== resultsEl) {
      resultsEl.innerHTML = '';
      resultsEl.appendChild(gridEl);
      isShowingEmpty = false;
    }

    const sameOrder =
      nextSkus.length === lastRenderedSkus.length &&
      nextSkus.every((sku, index) => sku === lastRenderedSkus[index]);

    if (!sameOrder) {
      reconcileGridChildren(nextCards);
      lastRenderedSkus = nextSkus;
    }
  }

  function syncControlInputs() {
    const searchInput = container.querySelector('#catalog-search');
    const scaleSelect = container.querySelector('#catalog-scale-filter');

    if (searchInput && searchInput.value !== state.query) {
      searchInput.value = state.query;
    }
    if (scaleSelect && scaleSelect.value !== String(state.scale)) {
      scaleSelect.value = String(state.scale);
    }
  }

  function findProductBySku(sku) {
    return allProducts.find((p) => p.sku === sku) || null;
  }

  function resetFilters() {
    state.category = 'all';
    state.query = '';
    state.scale = 'all';
    syncControlInputs();
    renderResults();
  }

  function updateProducts(nextProducts) {
    allProducts = Array.isArray(nextProducts) ? [...nextProducts] : [];
    const activeSkus = new Set(allProducts.map((p) => p?.sku).filter(Boolean));
    for (const cachedSku of cardCache.keys()) {
      if (!activeSkus.has(cachedSku)) {
        cardCache.delete(cachedSku);
      }
    }
    renderResults();
  }

  function bindEvents() {
    container.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const tabBtn = target.closest('.category-tab[data-category]');
      if (tabBtn) {
        const nextCategory = tabBtn.getAttribute('data-category') || 'all';
        if (state.category !== nextCategory) {
          state.category = nextCategory;
          renderResults();
        }
        return;
      }

      const resetBtn = target.closest('[data-action="reset-filters"]');
      if (resetBtn) {
        resetFilters();
        return;
      }

      const quickAddBtn = target.closest('[data-action="quick-add"]');
      if (quickAddBtn) {
        const sku = quickAddBtn.getAttribute('data-sku');
        const product = findProductBySku(sku);
        if (product) {
          onQuickAdd(product, getActiveScaleForProduct(product), SITE_CONFIG.defaultMaterial);
        }
        return;
      }

      const configureEl = target.closest('[data-action="configure"]');
      if (configureEl) {
        const sku = configureEl.getAttribute('data-sku');
        const product = findProductBySku(sku);
        if (product) {
          onSelectProduct(product, getActiveScaleForProduct(product));
        }
      }
    });

    container.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const mediaEl = target.closest('.product-card__media[data-action="configure"]');
      if (mediaEl) {
        event.preventDefault();
        const sku = mediaEl.getAttribute('data-sku');
        const product = findProductBySku(sku);
        if (product) {
          onSelectProduct(product, getActiveScaleForProduct(product));
        }
      }
    });

    const searchInput = container.querySelector('#catalog-search');
    const scaleSelect = container.querySelector('#catalog-scale-filter');

    searchInput?.addEventListener('input', (event) => {
      state.query = event.target.value || '';
      renderResults();
    });

    scaleSelect?.addEventListener('change', (event) => {
      state.scale = event.target.value || 'all';
      renderResults();
    });
  }

  renderShell();
  syncControlInputs();
  renderResults();
  bindEvents();

  return {
    updateProducts,
    resetFilters,
  };
}
