import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';

import { SITE_CONFIG } from './config/siteConfig.js';
import { CATALOG_PRODUCTS } from './data/catalog.js';
import { addCatalogItem, getCartSummary, subscribeCart } from './logic/cart.js';
import { mountCatalogView } from './components/catalogView.js';
import { mountProductModal } from './components/productModal.js';
import { mountCustomOrderSection } from './components/customOrderSection.js';
import { mountCartDrawer } from './components/cartDrawer.js';

const FAQ_ITEMS = [
  {
    id: 'tiempos-entrega',
    question: '¿Cuánto tardan las piezas y cómo se entregan?',
    answer: `${SITE_CONFIG.leadTimeNote} Si tenés fecha límite de entrega en facultad o estudio, avisanos al mandar tu pedido por WhatsApp para reservar lugar.`,
  },
  {
    id: 'escalas-no-estandar',
    question: '¿Puedo pedir escalas raras como 1:33, 1:40 o 1:150?',
    answer:
      'Sí. Podés usar la calculadora de escala para ver exactamente cuántos centímetros o milímetros va a medir tu pieza y sumarla al pedido desde "Otra escala" o desde el formulario de pedido a medida.',
  },
  {
    id: 'modelos-propios',
    question: '¿Cómo mando un modelo que diseñé yo o encontré en internet?',
    answer:
      'Podés pegar el link directo del modelo en la sección "Pedido a medida" o mandarnos tu archivo (.STL, .3MF, .OBJ, .STEP o .SKP) por WhatsApp cuando enviás el pedido. Si necesitás una mano para exportarlo desde SketchUp, Rhino o Revit, escribinos y te ayudamos.',
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createToastManager(rootEl) {
  if (!rootEl) return () => {};
  rootEl.innerHTML = `<div class="toast-stack" id="toast-stack"></div>`;
  const stackEl = rootEl.querySelector('#toast-stack');

  return function showToast(message, variant = 'info', action = null) {
    if (!stackEl || !message) return;

    const variantClass =
      variant === 'success'
        ? 'toast--ok'
        : variant === 'caution' || variant === 'warning'
          ? 'toast--warn'
          : '';

    const toast = document.createElement('div');
    toast.className = `toast${variantClass ? ` ${variantClass}` : ''}`;
    toast.setAttribute('role', 'status');

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    if (action?.label && typeof action.onClick === 'function') {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn--secondary btn--sm';
      actionBtn.textContent = action.label;
      actionBtn.addEventListener('click', () => {
        action.onClick();
        toast.remove();
      });
      toast.appendChild(actionBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn--ghost btn--sm';
    closeBtn.style.color = '#F6F4EF';
    closeBtn.setAttribute('aria-label', 'Cerrar notificación');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => toast.remove());
    toast.appendChild(closeBtn);

    stackEl.appendChild(toast);

    while (stackEl.children.length > 4) {
      stackEl.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      toast.remove();
    }, 4200);
  };
}

function renderHeader(headerEl, onOpenDrawer) {
  if (!headerEl) return;
  headerEl.classList.add('site-header');

  headerEl.innerHTML = `
    <div class="container header-inner">
      <a href="#hero" class="brand-link">
        <span class="brand-mark" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <path
              d="M12 12L20 7.25M12 12L4 7.25M12 12V21.25"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linejoin="round"
            />
          </svg>
        </span>
        <span>
          <span class="brand-name">${escapeHtml(SITE_CONFIG.brandName)}</span>
        </span>
      </a>

      <nav class="site-nav" aria-label="Navegación principal">
        <a href="#catalogo" class="nav-link">Catálogo</a>
        <a href="#personalizados" class="nav-link">Calculadora de escala</a>
        <a href="#guia" class="nav-link">Preguntas frecuentes</a>
      </nav>

      <div class="header-actions">
        <button
          type="button"
          class="cart-trigger"
          id="header-cart-trigger"
          aria-label="Abrir pedido"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M6 7H18L19.2 20H4.8L6 7Z"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <path
              d="M9 7V6C9 4.34315 10.3431 3 12 3C13.6569 3 15 4.34315 15 6V7"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
            />
          </svg>
          <span>Pedido</span>
          <span class="cart-count mono" id="header-cart-count">0</span>
        </button>
      </div>
    </div>
  `;

  headerEl.querySelector('#header-cart-trigger')?.addEventListener('click', onOpenDrawer);

  const updateBadge = (summary) => {
    const countEl = headerEl.querySelector('#header-cart-count');
    if (!countEl) return;
    countEl.textContent = String(summary?.totalUnits ?? 0);
  };

  updateBadge(getCartSummary());
  subscribeCart((_, summary) => updateBadge(summary));
}

function renderHero(heroEl) {
  if (!heroEl) return;
  heroEl.classList.add('hero');

  heroEl.innerHTML = `
    <div class="container">
      <div class="hero-grid">
        <div class="hero-copy">
          <span class="hero-eyebrow">Arquitectura · Diseño · Maquetas a escala</span>
          <h1 class="hero-title">Piezas a escala para tus maquetas</h1>
          <p class="hero-lead">
            ${escapeHtml(SITE_CONFIG.tagline)} Elegí escala y color, o calculá tu medida personalizada y mandanos el pedido por WhatsApp.
          </p>

          <div class="hero-actions">
            <a href="#catalogo" class="btn btn--primary btn--lg">Ver catálogo</a>
            <a href="#personalizados" class="btn btn--secondary btn--lg">Calculadora de escala</a>
          </div>

          <div class="hero-meta" aria-label="Ventajas del servicio">
            <span><strong>20 modelos</strong> listos</span>
            <span><strong>Escalas 1:200 a 1:10</strong> y a medida</span>
            <span><strong>10% OFF</strong> (3–5 uds.) · <strong>18% OFF</strong> (6+ uds.)</span>
          </div>
        </div>

        <div class="hero-media">
          <figure class="hero-figure">
            <img
              src="./images/hero-maqueta.png"
              alt="Maqueta arquitectónica impresa en 3D en tono blanco mate con figuras humanas, árboles y mobiliario a escala"
            />
            <figcaption class="hero-caption">
              <span>Piezas a escala en blanco maqueta</span>
              <span>Un color o varios colores</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </div>
  `;
}

function renderFaqSection(sectionEl) {
  if (!sectionEl) return;
  sectionEl.classList.add('section');

  sectionEl.innerHTML = `
    <div class="container">
      <div class="section-header">
        <span class="section-eyebrow">Dudas comunes</span>
        <h2 class="section-title">Preguntas frecuentes</h2>
      </div>

      <div class="faq-list" id="faq-accordion">
        ${FAQ_ITEMS.map(
          (item, index) => `
            <article class="faq-item${index === 0 ? ' is-open' : ''}">
              <h3>
                <button
                  type="button"
                  class="faq-trigger"
                  id="faq-btn-${escapeHtml(item.id)}"
                  aria-expanded="${index === 0 ? 'true' : 'false'}"
                  aria-controls="faq-panel-${escapeHtml(item.id)}"
                >
                  <span>${escapeHtml(item.question)}</span>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M4 6L8 10L12 6"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>
              </h3>
              <div
                id="faq-panel-${escapeHtml(item.id)}"
                class="faq-panel"
                role="region"
                aria-labelledby="faq-btn-${escapeHtml(item.id)}"
                ${index === 0 ? '' : 'hidden'}
              >
                <p>${escapeHtml(item.answer)}</p>
              </div>
            </article>
          `,
        ).join('')}
      </div>
    </div>
  `;

  const accordion = sectionEl.querySelector('#faq-accordion');
  accordion?.addEventListener('click', (event) => {
    const trigger = event.target.closest('.faq-trigger');
    if (!trigger) return;
    const itemEl = trigger.closest('.faq-item');
    const panelId = trigger.getAttribute('aria-controls');
    const panelEl = panelId ? sectionEl.querySelector(`#${panelId}`) : null;
    if (!itemEl || !panelEl) return;

    const isExpanded = trigger.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;

    trigger.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
    itemEl.classList.toggle('is-open', nextExpanded);
    panelEl.hidden = !nextExpanded;
  });
}

function renderFooter(footerEl) {
  if (!footerEl) return;
  footerEl.classList.add('site-footer');

  const optionalContacts = [];
  if (SITE_CONFIG.instagramHandle) {
    optionalContacts.push(`Instagram: ${SITE_CONFIG.instagramHandle}`);
  }
  if (SITE_CONFIG.email) {
    optionalContacts.push(`Email: ${SITE_CONFIG.email}`);
  }

  footerEl.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div>
          <strong class="brand-name">${escapeHtml(SITE_CONFIG.brandName)}</strong>
          <p>
            Piezas a escala y pedidos personalizados para entregas de arquitectura y diseño.
          </p>
        </div>

        <div>
          <h4>Retiro y tiempos</h4>
          <p>${escapeHtml(SITE_CONFIG.location)}</p>
          <p>${escapeHtml(SITE_CONFIG.leadTimeNote)}</p>
          ${
            optionalContacts.length > 0
              ? `<p>${escapeHtml(optionalContacts.join(' · '))}</p>`
              : ''
          }
        </div>

        <div>
          <h4>Secciones</h4>
          <a href="#catalogo">Catálogo de piezas</a>
          <a href="#personalizados">Calculadora y pedido a medida</a>
          <a href="#guia">Preguntas frecuentes</a>
        </div>
      </div>

      <div class="footer-note">
        <span>
          Precios orientativos en ${escapeHtml(SITE_CONFIG.currency)} sujetos a confirmación por WhatsApp.
        </span>
      </div>
    </div>
  `;
}

function initApp() {
  const showToast = createToastManager(document.querySelector('#toast-root'));
  const cartDrawer = mountCartDrawer(document.querySelector('#cart-drawer-root'), {
    onToast: showToast,
  });

  const handleItemAdded = (addedItem, meta = {}) => {
    const label = addedItem?.name || 'Pieza';
    const scaleInfo = addedItem?.scaleLabel ? ` (${addedItem.scaleLabel})` : '';
    if (meta.viaWhatsApp) {
      showToast(`Sumado "${label}${scaleInfo}". Abriendo WhatsApp...`, 'success');
      return;
    }
    showToast(`Sumado al pedido: ${label}${scaleInfo}`, 'success', {
      label: 'Ver pedido',
      onClick: () => cartDrawer.open(),
    });
  };

  const productModal = mountProductModal(document.querySelector('#modal-root'), {
    onAdded: handleItemAdded,
  });

  const catalogEl = document.querySelector('#catalogo');
  catalogEl?.classList.add('section');

  mountCatalogView({
    container: catalogEl,
    products: CATALOG_PRODUCTS,
    onSelectProduct: (product, initialScale) => {
      productModal.open(product, initialScale);
    },
    onQuickAdd: (product, activeScale, activeMaterial) => {
      const added = addCatalogItem({
        product,
        scaleDenominator: activeScale || product.referenceScale || SITE_CONFIG.defaultScale,
        materialId: activeMaterial || SITE_CONFIG.defaultMaterial,
        colorModeId: SITE_CONFIG.defaultColorMode,
        swatchId: SITE_CONFIG.defaultSwatch,
        quantity: 1,
      });
      handleItemAdded(added);
    },
  });

  mountCustomOrderSection(document.querySelector('#personalizados'), {
    onAdded: handleItemAdded,
    onToast: showToast,
  });

  renderHeader(document.querySelector('#site-header'), () => cartDrawer.open());
  renderHero(document.querySelector('#hero'));
  renderFaqSection(document.querySelector('#guia'));
  renderFooter(document.querySelector('#site-footer'));
}

initApp();
