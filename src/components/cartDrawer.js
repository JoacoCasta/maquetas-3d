import { SITE_CONFIG } from '../config/siteConfig.js';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  clearCart,
  getCart,
  getCartSummary,
  removeCartItem,
  subscribeCart,
  updateItemQuantity,
} from '../logic/cart.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatCatalogDimensions(dimensionsMm) {
  if (!dimensionsMm) return '';
  const { widthMm, depthMm, heightMm } = dimensionsMm;
  const parts = [widthMm, depthMm, heightMm].filter((v) => Number.isFinite(v) && v > 0);
  if (parts.length === 0) return '';
  return `${widthMm || '-'} × ${depthMm || '-'} × ${heightMm || '-'} mm`;
}

function findSwatchHex(swatchId) {
  const match = SITE_CONFIG.monocolorSwatches.find((s) => s.id === swatchId);
  return match ? match.hex : null;
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

export function mountCartDrawer(container, { onToast } = {}) {
  if (!container) return { open: () => {}, close: () => {}, toggle: () => {} };

  let isOpen = false;
  let lastFocusedElement = null;

  const customerInfo = {
    name: '',
    faculty: '',
    deadline: '',
    deliveryMethod: 'A coordinar',
  };

  container.innerHTML = `
    <div class="drawer-backdrop" id="cart-drawer-backdrop" hidden>
      <aside
        class="drawer-panel"
        id="cart-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabindex="-1"
      >
        <header class="drawer-header">
          <div class="config-group">
            <h2 id="cart-drawer-title">
              Tu pedido <span class="badge badge--mono" id="drawer-item-count"></span>
            </h2>
          </div>
          <button
            type="button"
            class="icon-btn"
            id="drawer-close-btn"
            aria-label="Cerrar pedido"
          >
            &times;
          </button>
        </header>

        <div class="drawer-body">
          ${
            SITE_CONFIG.isPlaceholderContact
              ? `
              <div class="placeholder-alert" role="note">
                <strong>Número de prueba:</strong> cambiá el WhatsApp en
                <code>src/config/siteConfig.js</code> antes de compartir el catálogo. También podés copiar el mensaje.
              </div>
            `
              : ''
          }

          <div id="drawer-items-region"></div>

          <section class="cart-customer-form" id="drawer-customer-section" aria-label="Tus datos opcionales">
            <h3 class="config-label">Datos opcionales</h3>
            <div class="form-grid-2">
              <div class="field">
                <label class="field__label" for="drawer-customer-name">Nombre</label>
                <input
                  id="drawer-customer-name"
                  class="field__input"
                  type="text"
                  placeholder="Tu nombre"
                />
              </div>
              <div class="field">
                <label class="field__label" for="drawer-customer-faculty">Facultad / Estudio</label>
                <input
                  id="drawer-customer-faculty"
                  class="field__input"
                  type="text"
                  placeholder="Ej: FADU, UNLP, Estudio"
                />
              </div>
            </div>
            <div class="form-grid-2">
              <div class="field">
                <label class="field__label" for="drawer-customer-deadline">Fecha de entrega</label>
                <input
                  id="drawer-customer-deadline"
                  class="field__input"
                  type="date"
                />
              </div>
              <div class="field">
                <label class="field__label" for="drawer-customer-delivery">Retiro / Envío</label>
                <select id="drawer-customer-delivery" class="field__select">
                  <option value="A coordinar">A coordinar</option>
                  <option value="Retiro por taller">Retiro por taller</option>
                  <option value="Envío a coordinar">Envío a coordinar</option>
                </select>
              </div>
            </div>
          </section>

          <details class="whatsapp-preview" id="drawer-whatsapp-preview">
            <summary>Ver mensaje para WhatsApp</summary>
            <pre class="mono" id="drawer-whatsapp-text"></pre>
          </details>
        </div>

        <footer class="drawer-footer" id="drawer-footer"></footer>
      </aside>
    </div>
  `;

  const backdrop = container.querySelector('#cart-drawer-backdrop');
  const closeBtn = container.querySelector('#drawer-close-btn');
  const countBadge = container.querySelector('#drawer-item-count');
  const itemsRegion = container.querySelector('#drawer-items-region');
  const customerSection = container.querySelector('#drawer-customer-section');
  const whatsappPreviewDetails = container.querySelector('#drawer-whatsapp-preview');
  const whatsappPreviewText = container.querySelector('#drawer-whatsapp-text');
  const footer = container.querySelector('#drawer-footer');

  const nameInput = container.querySelector('#drawer-customer-name');
  const facultyInput = container.querySelector('#drawer-customer-faculty');
  const deadlineInput = container.querySelector('#drawer-customer-deadline');
  const deliverySelect = container.querySelector('#drawer-customer-delivery');

  function updateWhatsAppOutputs() {
    const message = buildWhatsAppMessage(customerInfo);
    const url = buildWhatsAppUrl(customerInfo);

    if (whatsappPreviewText) {
      whatsappPreviewText.textContent = message;
    }

    const waLink = footer?.querySelector('#drawer-whatsapp-link');
    if (waLink) {
      waLink.setAttribute('href', url);
    }
  }

  function renderCartContent(items = getCart(), summary = getCartSummary()) {
    if (countBadge) {
      countBadge.textContent = summary.isEmpty
        ? '0'
        : `${summary.totalUnits} ${summary.totalUnits === 1 ? 'ud.' : 'uds.'}`;
    }

    if (summary.isEmpty) {
      itemsRegion.innerHTML = `
        <div class="cart-empty">
          <p><strong>Todavía no sumaste piezas a tu pedido.</strong></p>
          <p class="field__hint">
            Elegí figuras, muebles o árboles del catálogo, o cargá tu propio modelo en cualquier escala.
          </p>
          <div class="form-actions">
            <a href="#catalogo" class="btn btn--primary btn--sm" data-drawer-nav>Ver catálogo</a>
            <a href="#personalizados" class="btn btn--secondary btn--sm" data-drawer-nav>Pedido a medida</a>
          </div>
        </div>
      `;
      customerSection.hidden = true;
      whatsappPreviewDetails.hidden = false;
    } else {
      customerSection.hidden = false;
      whatsappPreviewDetails.hidden = false;

      itemsRegion.innerHTML = `
        <ul class="cart-items" aria-label="Piezas en tu pedido">
          ${items
            .map((item) => {
              const isCustom = item.type === 'custom';
              const badgeLabel = isCustom ? '[PERSONALIZADO]' : `[${item.sku}]`;
              const swatchHex =
                item.colorModeId === 'monocolor' ? findSwatchHex(item.swatchId) : null;
              const catalogDims = !isCustom ? formatCatalogDimensions(item.dimensionsMm) : '';
              const scaleMeta = isCustom
                ? [item.scaleLabel, item.targetDimensionsMm].filter(Boolean).join(' · ')
                : catalogDims
                  ? `${item.scaleLabel} (${catalogDims})`
                  : item.scaleLabel;

              const priceDisplay = item.isQuoteOnly ? 'A cotizar' : item.formattedTotal;
              const unitNote =
                !item.isQuoteOnly && item.quantity > 1
                  ? `${item.formattedUnit} c/u`
                  : item.isQuoteOnly
                    ? 'A confirmar por WhatsApp'
                    : '';

              return `
                <li class="cart-item" data-item-id="${escapeHtml(item.id)}">
                  <div class="cart-item__top">
                    <span class="cart-item__sku mono">${escapeHtml(badgeLabel)}</span>
                    <button
                      type="button"
                      class="btn btn--ghost btn--sm"
                      data-remove-id="${escapeHtml(item.id)}"
                      aria-label="Quitar ${escapeHtml(item.name)}"
                    >
                      Quitar
                    </button>
                  </div>

                  <h3 class="cart-item__title">${escapeHtml(item.name)}</h3>

                  <div class="cart-item__meta">
                    <div><strong>Escala:</strong> ${escapeHtml(scaleMeta || 'A definir')}</div>
                    <div>
                      <strong>Color:</strong>
                      ${escapeHtml(item.colorModeName)}
                      ${
                        swatchHex
                          ? `<span class="swatch-dot" style="width: 0.72rem; height: 0.72rem; vertical-align: middle; background-color: ${escapeHtml(swatchHex)}"></span>`
                          : ''
                      }
                      (${escapeHtml(item.swatchName)})
                    </div>
                    ${
                      item.materialId && item.materialId !== SITE_CONFIG.defaultMaterial
                        ? `<div><strong>Material:</strong> ${escapeHtml(item.materialName)}</div>`
                        : ''
                    }
                    ${
                      isCustom && item.modelUrl
                        ? `<div class="mono"><strong>Link:</strong> ${escapeHtml(item.modelUrl)}</div>`
                        : ''
                    }
                    ${
                      isCustom && item.fileName
                        ? `<div><strong>Archivo:</strong> <span class="mono">${escapeHtml(item.fileName)}</span> <em>(adjuntar al abrir WhatsApp)</em></div>`
                        : ''
                    }
                    ${
                      item.deadline
                        ? `<div><strong>Entrega:</strong> ${escapeHtml(item.deadline)}</div>`
                        : ''
                    }
                    ${
                      item.notes
                        ? `<div><strong>Notas:</strong> ${escapeHtml(item.notes)}</div>`
                        : ''
                    }
                    ${
                      item.discountLabel
                        ? `<div class="discount-tag">${escapeHtml(item.discountLabel)}</div>`
                        : ''
                    }
                  </div>

                  <div class="cart-item__bottom">
                    <div class="stepper" role="group" aria-label="Cantidad de ${escapeHtml(item.name)}">
                      <button
                        type="button"
                        class="stepper__btn"
                        data-qty-dec="${escapeHtml(item.id)}"
                        aria-label="Disminuir cantidad"
                      >
                        −
                      </button>
                      <span class="stepper__value mono">${escapeHtml(item.quantity)}</span>
                      <button
                        type="button"
                        class="stepper__btn"
                        data-qty-inc="${escapeHtml(item.id)}"
                        aria-label="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>

                    <div class="cart-item__price">
                      <span>${escapeHtml(priceDisplay)}</span>
                      ${
                        unitNote
                          ? ` <span class="field__hint">(${escapeHtml(unitNote)})</span>`
                          : ''
                      }
                    </div>
                  </div>
                </li>
              `;
            })
            .join('')}
        </ul>
      `;
    }

    const waUrl = buildWhatsAppUrl(customerInfo);
    const totalLabel = summary.isEmpty ? '$0' : summary.formattedSummaryTotal;

    footer.innerHTML = `
      <div class="config-group">
        <div class="price-readout">
          <span class="field__label">Total orientativo</span>
          <strong>${escapeHtml(totalLabel)}</strong>
        </div>
        ${
          summary.estimatedDiscountAmount > 0
            ? `<p class="field__hint">Incluye descuento por cantidad aplicado.</p>`
            : summary.hasQuoteOnlyItems
              ? `<p class="field__hint">Los ítems a medida o en otra escala se confirman por WhatsApp.</p>`
              : `<p class="field__hint">Precios orientativos en ARS sujetos a confirmación por WhatsApp.</p>`
        }
      </div>

      <a
        id="drawer-whatsapp-link"
        class="btn btn--primary btn--block"
        href="${escapeHtml(waUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${summary.isEmpty ? 'Consultar por WhatsApp' : 'Enviar pedido por WhatsApp'}
      </a>
      <div class="color-mode-row">
        <button type="button" class="btn btn--secondary" id="drawer-copy-btn">
          Copiar mensaje
        </button>
        <button
          type="button"
          class="btn btn--ghost"
          id="drawer-clear-btn"
          ${summary.isEmpty ? 'disabled' : ''}
        >
          Vaciar
        </button>
      </div>
    `;

    updateWhatsAppOutputs();
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape' && isOpen) {
      close();
    }
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    lastFocusedElement = document.activeElement;
    backdrop.hidden = false;
    document.body.classList.add('drawer-open');
    document.addEventListener('keydown', handleKeyDown);
    renderCartContent(getCart(), getCartSummary());
    closeBtn?.focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    backdrop.hidden = true;
    document.body.classList.remove('drawer-open');
    document.removeEventListener('keydown', handleKeyDown);
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  function toggle() {
    if (isOpen) {
      close();
    } else {
      open();
    }
  }

  closeBtn?.addEventListener('click', close);

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      close();
    }
  });

  itemsRegion?.addEventListener('click', (e) => {
    const navLink = e.target.closest('[data-drawer-nav]');
    if (navLink) {
      close();
      return;
    }

    const removeBtn = e.target.closest('[data-remove-id]');
    if (removeBtn) {
      const id = removeBtn.getAttribute('data-remove-id');
      removeCartItem(id);
      onToast?.('Ítem quitado del pedido.', 'info');
      return;
    }

    const decBtn = e.target.closest('[data-qty-dec]');
    if (decBtn) {
      const id = decBtn.getAttribute('data-qty-dec');
      const current = getCart().find((item) => item.id === id);
      if (current) {
        updateItemQuantity(id, current.quantity - 1);
      }
      return;
    }

    const incBtn = e.target.closest('[data-qty-inc]');
    if (incBtn) {
      const id = incBtn.getAttribute('data-qty-inc');
      const current = getCart().find((item) => item.id === id);
      if (current) {
        updateItemQuantity(id, current.quantity + 1);
      }
    }
  });

  footer?.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('#drawer-copy-btn');
    if (copyBtn) {
      try {
        await copyTextToClipboard(buildWhatsAppMessage(customerInfo));
        onToast?.('Mensaje copiado al portapapeles.', 'success');
      } catch {
        onToast?.('No pudimos copiar automáticamente. Podés copiarlo desde la vista previa.', 'caution');
      }
      return;
    }

    const clearBtn = e.target.closest('#drawer-clear-btn');
    if (clearBtn && !clearBtn.disabled) {
      clearCart();
      onToast?.('Pedido vaciado.', 'info');
    }
  });

  nameInput?.addEventListener('input', (e) => {
    customerInfo.name = e.target.value;
    updateWhatsAppOutputs();
  });

  facultyInput?.addEventListener('input', (e) => {
    customerInfo.faculty = e.target.value;
    updateWhatsAppOutputs();
  });

  deadlineInput?.addEventListener('change', (e) => {
    customerInfo.deadline = e.target.value;
    updateWhatsAppOutputs();
  });

  deliverySelect?.addEventListener('change', (e) => {
    customerInfo.deliveryMethod = e.target.value;
    updateWhatsAppOutputs();
  });

  subscribeCart((items, summary) => {
    renderCartContent(items, summary);
  });

  renderCartContent(getCart(), getCartSummary());

  return { open, close, toggle };
}
