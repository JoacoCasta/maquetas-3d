import { SITE_CONFIG } from '../config/siteConfig.js';
import {
  calculateProductQuote,
  computeScaledDimensionsMm,
  formatArs,
  getFdmAdvisory,
  parseScaleInput,
} from '../logic/pricing.js';
import { addCatalogItem } from '../logic/cart.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCategoryLabel(categoryId) {
  const match = SITE_CONFIG.categories.find((c) => c.id === categoryId);
  return match ? match.label : categoryId || 'Catálogo';
}

function formatCmFromMm(mm) {
  if (!Number.isFinite(mm) || mm <= 0) return '0';
  return (mm / 10).toFixed(1).replace('.', ',');
}

export function mountProductModal(container, { onAdded } = {}) {
  if (!container) {
    throw new Error('mountProductModal requiere un elemento container válido.');
  }

  let currentProduct = null;
  let previouslyFocused = null;

  const state = {
    scaleDenominator: SITE_CONFIG.defaultScale,
    isCustomScale: false,
    customScaleRaw: '',
    materialId: SITE_CONFIG.defaultMaterial,
    colorModeId: SITE_CONFIG.defaultColorMode,
    swatchId: SITE_CONFIG.defaultSwatch,
    quantity: 1,
    notes: '',
    customScaleError: '',
  };

  function getResolvedScale() {
    if (!state.isCustomScale) {
      return state.scaleDenominator;
    }
    return parseScaleInput(state.customScaleRaw);
  }

  function getCurrentQuote() {
    if (!currentProduct) return null;
    const resolvedScale = getResolvedScale();

    if (state.isCustomScale && !resolvedScale) {
      return {
        isQuoteOnly: true,
        invalidCustomScale: true,
        unitPrice: null,
        subtotal: null,
        discountRate: 0,
        discountLabel: null,
        discountAmount: null,
        finalTotal: null,
        formattedUnit: 'A cotizar',
        formattedTotal: 'A cotizar',
        dimensionsMm: null,
        fdmAdvisory: {
          level: 'caution',
          message: 'Ingresá una escala numérica válida (ej: 33 para 1:33) para ver el tamaño final.',
        },
      };
    }

    const quote = calculateProductQuote({
      product: currentProduct,
      scaleDenominator: resolvedScale,
      isCustomScale: state.isCustomScale,
      materialId: state.materialId,
      colorModeId: state.colorModeId,
      quantity: state.quantity,
    });

    const dimensionsMm = computeScaledDimensionsMm(currentProduct.realDimensionsCm, resolvedScale);
    return {
      ...quote,
      invalidCustomScale: false,
      dimensionsMm,
      fdmAdvisory: getFdmAdvisory(dimensionsMm, state.materialId),
    };
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  function close() {
    document.removeEventListener('keydown', handleKeyDown);
    document.body.classList.remove('modal-open');
    container.innerHTML = '';
    currentProduct = null;

    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      try {
        previouslyFocused.focus();
      } catch {
        // Ignorar si el elemento ya no está en el DOM
      }
    }
    previouslyFocused = null;
  }

  function renderScaleButtonsHtml() {
    const standardBtns = SITE_CONFIG.scales
      .map((s) => {
        const isActive = !state.isCustomScale && Number(state.scaleDenominator) === Number(s.value);
        return `
          <button
            type="button"
            class="scale-btn${isActive ? ' is-active' : ''}"
            data-action="select-scale"
            data-scale="${escapeHtml(s.value)}"
            aria-pressed="${isActive ? 'true' : 'false'}"
          >
            <span class="scale-btn__label">${escapeHtml(s.label)}</span>
          </button>
        `;
      })
      .join('');

    return `
      ${standardBtns}
      <button
        type="button"
        class="scale-btn${state.isCustomScale ? ' is-active' : ''}"
        data-action="toggle-custom-scale"
        aria-pressed="${state.isCustomScale ? 'true' : 'false'}"
      >
        <span class="scale-btn__label">Otra escala</span>
      </button>
    `;
  }

  function renderCustomScaleRowHtml() {
    if (!state.isCustomScale) return '';
    const parsed = parseScaleInput(state.customScaleRaw);
    const isStandardMatch =
      parsed !== null && SITE_CONFIG.scales.some((s) => Number(s.value) === Number(parsed));

    return `
      <div class="custom-scale-row">
        <div class="field" style="width: 100%;">
          <label class="field__label" for="modal-custom-scale-input">
            Escribí tu escala (1:X)
          </label>
          <input
            id="modal-custom-scale-input"
            type="text"
            inputmode="decimal"
            class="field__input mono"
            placeholder="Ej: 33 para 1:33"
            value="${escapeHtml(state.customScaleRaw)}"
          />
          ${
            state.customScaleError
              ? `<p class="field__hint" style="color: var(--warn-ink);">${escapeHtml(state.customScaleError)}</p>`
              : isStandardMatch
                ? `<p class="field__hint">La escala 1:${escapeHtml(parsed)} también está arriba con precio directo.</p>`
                : `<p class="field__hint">Podés poner cualquier escala (ej. 33, 40 o 125). Te pasamos el precio por WhatsApp.</p>`
          }
        </div>
      </div>
    `;
  }

  function renderDimsAndAdvisoryHtml() {
    const quote = getCurrentQuote();
    const resolvedScale = getResolvedScale();

    let dimsText = 'Ingresá una escala (ej: 33) para ver cuánto mide en tu maqueta.';
    if (quote?.dimensionsMm && resolvedScale) {
      const { heightMm, widthMm, depthMm } = quote.dimensionsMm;
      dimsText = `Alto ${escapeHtml(heightMm)} mm (${formatCmFromMm(heightMm)} cm) · ${escapeHtml(widthMm)} × ${escapeHtml(depthMm)} mm`;
    }

    const level = quote?.fdmAdvisory?.level || 'ok';
    const message = quote?.fdmAdvisory?.message || '';
    const showAdvisory = level !== 'ok' && message;

    return `
      <div class="dims-preview">
        <span>Tamaño en maqueta${resolvedScale ? ` (1:${escapeHtml(resolvedScale)})` : ''}:</span>
        <strong>${dimsText}</strong>
      </div>
      ${
        showAdvisory
          ? `<div class="advisory-banner is-${escapeHtml(level)}">${escapeHtml(message)}</div>`
          : ''
      }
    `;
  }

  function renderMaterialOptionsHtml() {
    return SITE_CONFIG.materials
      .map((mat) => {
        const extra =
          mat.multiplier > 1 ? ` (+${Math.round((mat.multiplier - 1) * 100)}%)` : '';
        return `
          <option value="${escapeHtml(mat.id)}" ${state.materialId === mat.id ? 'selected' : ''}>
            ${escapeHtml(mat.name)}${escapeHtml(extra)}
          </option>
        `;
      })
      .join('');
  }

  function renderColorSectionHtml() {
    const modeButtons = SITE_CONFIG.colorModes
      .map((mode) => {
        const isActive = state.colorModeId === mode.id;
        const extraPct = mode.multiplier > 1 ? Math.round((mode.multiplier - 1) * 100) : 0;
        const labelText = extraPct > 0 ? `${mode.name} (+${extraPct}%)` : mode.name;
        return `
          <button
            type="button"
            class="pill${isActive ? ' is-active' : ''}"
            data-action="select-color-mode"
            data-color-mode="${escapeHtml(mode.id)}"
            aria-pressed="${isActive ? 'true' : 'false'}"
          >
            ${escapeHtml(labelText)}
          </button>
        `;
      })
      .join('');

    let detailHtml = '';
    if (state.colorModeId === 'monocolor') {
      const swatches = SITE_CONFIG.monocolorSwatches
        .map((sw) => {
          const isActive = state.swatchId === sw.id;
          return `
            <button
              type="button"
              class="swatch-btn${isActive ? ' is-active' : ''}"
              data-action="select-swatch"
              data-swatch="${escapeHtml(sw.id)}"
              aria-pressed="${isActive ? 'true' : 'false'}"
            >
              <span class="swatch-dot" style="background-color: ${escapeHtml(sw.hex)};"></span>
              <span>${escapeHtml(sw.name)}</span>
            </button>
          `;
        })
        .join('');
      detailHtml = `<div class="swatch-grid" role="group" aria-label="Elegí un color">${swatches}</div>`;
    } else {
      const multicolorEntry = SITE_CONFIG.colorModes.find((c) => c.id === 'multicolor');
      detailHtml = `<p class="field__hint">${escapeHtml(multicolorEntry?.note || '')}</p>`;
    }

    return `
      <div class="color-mode-row" role="group" aria-label="Color">${modeButtons}</div>
      ${detailHtml}
    `;
  }

  function renderQtyHintHtml() {
    const qty = state.quantity;
    if (qty >= 6) {
      return '18% OFF aplicado (6+ unidades).';
    }
    if (qty >= 3) {
      return '10% OFF aplicado (3 a 5 uds.). Desde 6 uds. es 18% OFF.';
    }
    return '10% OFF desde 3 uds. · 18% OFF desde 6 uds.';
  }

  function renderSummaryHtml() {
    const quote = getCurrentQuote();
    const resolvedScale = getResolvedScale();

    if (!quote) return '';

    if (quote.isQuoteOnly) {
      const scaleDesc = resolvedScale ? `1:${resolvedScale}` : 'a medida';
      return `
        <div class="price-readout">
          <span>A cotizar</span>
          <span class="badge badge--mono">Escala ${escapeHtml(scaleDesc)}</span>
        </div>
        <p class="field__hint">
          Sumalo a tu pedido y te confirmamos el precio exacto por WhatsApp.
        </p>
        <button type="button" class="btn btn--primary btn--lg btn--block" data-action="add-to-cart">
          Agregar al pedido
        </button>
      `;
    }

    const discountTagHtml =
      quote.discountRate > 0 && quote.discountLabel
        ? `<span class="discount-tag">${escapeHtml(quote.discountLabel)} · Ahorrás ${escapeHtml(formatArs(quote.discountAmount))}</span>`
        : '';

    return `
      <div class="price-readout">
        <span>${escapeHtml(quote.formattedTotal)}</span>
        ${discountTagHtml}
      </div>
      <p class="field__hint">
        ${escapeHtml(quote.formattedUnit)} c/u × ${state.quantity} ${state.quantity === 1 ? 'unidad' : 'unidades'}
        · Escala 1:${escapeHtml(resolvedScale)}
      </p>
      <button type="button" class="btn btn--primary btn--lg btn--block" data-action="add-to-cart">
        Agregar al pedido
      </button>
    `;
  }

  function refreshScaleControls() {
    const scaleGrid = container.querySelector('[data-role="scale-grid"]');
    const customWrap = container.querySelector('[data-role="custom-scale-wrap"]');
    if (scaleGrid) scaleGrid.innerHTML = renderScaleButtonsHtml();
    if (customWrap) customWrap.innerHTML = renderCustomScaleRowHtml();
  }

  function refreshDynamicSections() {
    const dimsEl = container.querySelector('[data-role="dims-advisory"]');
    const colorEl = container.querySelector('[data-role="color-section"]');
    const qtyHintEl = container.querySelector('[data-role="qty-hint"]');
    const summaryEl = container.querySelector('[data-role="modal-summary"]');

    if (dimsEl) dimsEl.innerHTML = renderDimsAndAdvisoryHtml();
    if (colorEl) colorEl.innerHTML = renderColorSectionHtml();
    if (qtyHintEl) qtyHintEl.textContent = renderQtyHintHtml();
    if (summaryEl) summaryEl.innerHTML = renderSummaryHtml();
  }

  function renderModal() {
    if (!currentProduct) return;

    const dims = currentProduct.realDimensionsCm || {};
    const hasDims = dims.height || dims.width || dims.depth;
    const realDimsLabel = hasDims
      ? `${dims.height ?? '-'} × ${dims.width ?? '-'} × ${dims.depth ?? '-'} cm (Alto × Ancho × Prof.)`
      : 'Según escala elegida';

    const packListHtml =
      Array.isArray(currentProduct.packContents) && currentProduct.packContents.length > 0
        ? `
          <div class="pack-list">
            <strong>Qué incluye este pack:</strong>
            <ul>
              ${currentProduct.packContents.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
          </div>
        `
        : '';

    container.innerHTML = `
      <div class="modal-backdrop" data-role="modal-backdrop">
        <div
          class="modal-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-product-title"
        >
          <button
            type="button"
            class="modal-close"
            data-action="close-modal"
            aria-label="Cerrar detalle de pieza"
          >
            ×
          </button>

          <div class="modal-grid">
            <div class="modal-media">
              <img
                src="${escapeHtml(currentProduct.image)}"
                alt="${escapeHtml(currentProduct.name)}"
              />

              <div class="pack-list">
                <p><strong>Medida real aprox.:</strong> ${escapeHtml(realDimsLabel)}</p>
                ${currentProduct.fdmNote ? `<p>${escapeHtml(currentProduct.fdmNote)}</p>` : ''}
              </div>

              ${packListHtml}
            </div>

            <div class="modal-body">
              <div class="modal-sku mono">
                ${escapeHtml(currentProduct.sku)} · ${escapeHtml(getCategoryLabel(currentProduct.category))} · ${escapeHtml(currentProduct.unitLabel)}
              </div>
              <h2 id="modal-product-title" class="modal-title">${escapeHtml(currentProduct.name)}</h2>
              <p class="modal-desc">${escapeHtml(currentProduct.description)}</p>

              <div class="config-group">
                <div class="config-label">Escala de maqueta</div>
                <div class="scale-grid" data-role="scale-grid">
                  ${renderScaleButtonsHtml()}
                </div>
                <div data-role="custom-scale-wrap">
                  ${renderCustomScaleRowHtml()}
                </div>
              </div>

              <div class="config-group" data-role="dims-advisory">
                ${renderDimsAndAdvisoryHtml()}
              </div>

              <div class="config-group">
                <div class="config-label">Color</div>
                <div data-role="color-section">
                  ${renderColorSectionHtml()}
                </div>
              </div>

              <div class="form-grid-2">
                <div class="config-group">
                  <div class="config-label">Cantidad</div>
                  <div class="stepper">
                    <button
                      type="button"
                      class="stepper__btn"
                      data-action="qty-dec"
                      aria-label="Disminuir cantidad"
                    >
                      −
                    </button>
                    <input
                      id="modal-qty-input"
                      type="number"
                      min="1"
                      max="999"
                      class="stepper__value"
                      value="${state.quantity}"
                      aria-label="Cantidad de unidades"
                    />
                    <button
                      type="button"
                      class="stepper__btn"
                      data-action="qty-inc"
                      aria-label="Aumentar cantidad"
                    >
                      +
                    </button>
                  </div>
                  <p class="field__hint" data-role="qty-hint">${escapeHtml(renderQtyHintHtml())}</p>
                </div>

                <div class="field">
                  <label class="field__label" for="modal-material-select">Material / resistencia</label>
                  <select id="modal-material-select" class="field__select">
                    ${renderMaterialOptionsHtml()}
                  </select>
                </div>
              </div>

              <div class="config-group">
                <div class="field">
                  <label class="field__label" for="modal-notes-input">Notas opcionales</label>
                  <input
                    id="modal-notes-input"
                    type="text"
                    class="field__input"
                    placeholder="Ej: solo las sillas, o para entrega el viernes"
                    value="${escapeHtml(state.notes)}"
                  />
                </div>
              </div>

              <div class="modal-summary" data-role="modal-summary">
                ${renderSummaryHtml()}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindModalEvents() {
    container.onclick = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (target.matches('[data-role="modal-backdrop"]') || target.closest('[data-action="close-modal"]')) {
        close();
        return;
      }

      const scaleBtn = target.closest('[data-action="select-scale"]');
      if (scaleBtn) {
        const nextScale = Number(scaleBtn.getAttribute('data-scale'));
        if (Number.isFinite(nextScale) && nextScale > 0) {
          state.isCustomScale = false;
          state.scaleDenominator = nextScale;
          state.customScaleError = '';
          refreshScaleControls();
          refreshDynamicSections();
        }
        return;
      }

      const customToggleBtn = target.closest('[data-action="toggle-custom-scale"]');
      if (customToggleBtn) {
        state.isCustomScale = true;
        state.customScaleError = '';
        refreshScaleControls();
        refreshDynamicSections();
        container.querySelector('#modal-custom-scale-input')?.focus();
        return;
      }

      const colorModeBtn = target.closest('[data-action="select-color-mode"]');
      if (colorModeBtn) {
        const nextMode = colorModeBtn.getAttribute('data-color-mode');
        if (nextMode) {
          state.colorModeId = nextMode;
          refreshDynamicSections();
        }
        return;
      }

      const swatchBtn = target.closest('[data-action="select-swatch"]');
      if (swatchBtn) {
        const nextSwatch = swatchBtn.getAttribute('data-swatch');
        if (nextSwatch) {
          state.swatchId = nextSwatch;
          refreshDynamicSections();
        }
        return;
      }

      const qtyDecBtn = target.closest('[data-action="qty-dec"]');
      if (qtyDecBtn) {
        state.quantity = Math.max(1, state.quantity - 1);
        const qtyInput = container.querySelector('#modal-qty-input');
        if (qtyInput) qtyInput.value = String(state.quantity);
        refreshDynamicSections();
        return;
      }

      const qtyIncBtn = target.closest('[data-action="qty-inc"]');
      if (qtyIncBtn) {
        state.quantity = Math.min(999, state.quantity + 1);
        const qtyInput = container.querySelector('#modal-qty-input');
        if (qtyInput) qtyInput.value = String(state.quantity);
        refreshDynamicSections();
        return;
      }

      const addBtn = target.closest('[data-action="add-to-cart"]');
      if (addBtn) {
        if (!currentProduct) return;
        const resolvedScale = getResolvedScale();
        if (state.isCustomScale && !resolvedScale) {
          state.customScaleError = 'Ingresá una escala numérica válida (ej: 33 para 1:33).';
          refreshScaleControls();
          container.querySelector('#modal-custom-scale-input')?.focus();
          return;
        }

        const addedItem = addCatalogItem({
          product: currentProduct,
          scaleDenominator: resolvedScale,
          isCustomScale: state.isCustomScale,
          scaleLabel: `1:${resolvedScale}`,
          materialId: state.materialId,
          colorModeId: state.colorModeId,
          swatchId: state.colorModeId === 'monocolor' ? state.swatchId : undefined,
          quantity: state.quantity,
          notes: state.notes,
        });

        close();
        if (typeof onAdded === 'function') {
          onAdded(addedItem);
        }
      }
    };

    container.onchange = (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement && target.id === 'modal-material-select') {
        state.materialId = target.value || SITE_CONFIG.defaultMaterial;
        refreshDynamicSections();
      }
    };

    container.oninput = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;

      if (target.id === 'modal-custom-scale-input') {
        state.customScaleRaw = target.value;
        state.customScaleError = '';
        refreshDynamicSections();
        return;
      }

      if (target.id === 'modal-qty-input') {
        const parsed = Math.floor(Number(target.value));
        state.quantity = Number.isFinite(parsed) && parsed >= 1 ? Math.min(999, parsed) : 1;
        refreshDynamicSections();
        return;
      }

      if (target.id === 'modal-notes-input') {
        state.notes = target.value;
      }
    };
  }

  function open(product, initialScale = null) {
    if (!product || !product.sku) return;

    previouslyFocused = document.activeElement;
    document.body.classList.add('modal-open');

    currentProduct = product;

    const parsedInitial = parseScaleInput(initialScale);
    const isStandardInitial =
      parsedInitial !== null &&
      SITE_CONFIG.scales.some((s) => Number(s.value) === Number(parsedInitial));

    if (parsedInitial !== null && !isStandardInitial) {
      state.isCustomScale = true;
      state.customScaleRaw = String(parsedInitial);
      state.scaleDenominator = parsedInitial;
    } else {
      state.isCustomScale = false;
      state.customScaleRaw = '';
      state.scaleDenominator =
        parsedInitial ?? Number(product.referenceScale) ?? SITE_CONFIG.defaultScale;
    }

    state.materialId = SITE_CONFIG.defaultMaterial;
    state.colorModeId = SITE_CONFIG.defaultColorMode;
    state.swatchId = SITE_CONFIG.defaultSwatch;
    state.quantity = 1;
    state.notes = '';
    state.customScaleError = '';

    renderModal();
    bindModalEvents();

    document.addEventListener('keydown', handleKeyDown);
    const closeBtn = container.querySelector('[data-action="close-modal"]');
    closeBtn?.focus();
  }

  return {
    open,
    close,
  };
}
