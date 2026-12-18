import { SITE_CONFIG } from '../config/siteConfig.js';
import {
  convertRealToScaleMm,
  convertScaleMmToRealMeters,
  getFdmAdvisory,
  parseScaleInput,
} from '../logic/pricing.js';
import { addCustomItem, buildWhatsAppUrl } from '../logic/cart.js';

const CALC_PRESETS = [
  { id: 'persona', label: 'Persona 1,75 m', meters: 1.75 },
  { id: 'silla', label: 'Silla 0,85 m', meters: 0.85 },
  { id: 'puerta', label: 'Puerta 2,10 m', meters: 2.1 },
  { id: 'auto', label: 'Auto 4,50 m', meters: 4.5 },
  { id: 'arbol', label: 'Árbol 6,00 m', meters: 6.0 },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 KB';
  if (num >= 1024 * 1024) {
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(num / 1024))} KB`;
}

function formatMmReadout(mm) {
  if (!Number.isFinite(mm) || mm <= 0) return '0.0';
  return mm < 1 ? mm.toFixed(2) : mm.toFixed(1);
}

function formatCmReadout(mm) {
  if (!Number.isFinite(mm) || mm <= 0) return '0,0';
  return (mm / 10).toFixed(1).replace('.', ',');
}

function formatMetersInput(meters) {
  if (!Number.isFinite(meters) || meters < 0) return '';
  return String(Number(meters.toFixed(3)));
}

function formatMmInput(mm) {
  if (!Number.isFinite(mm) || mm < 0) return '';
  return String(Number(mm.toFixed(2)));
}

export function mountCustomOrderSection(container, { onAdded, onToast } = {}) {
  if (!container) return null;

  container.classList.add('section', 'section--stone');

  const calcState = {
    scaleDenominator: SITE_CONFIG.defaultScale || 50,
    realMeters: 1.75,
    modelMm: convertRealToScaleMm(1.75, SITE_CONFIG.defaultScale || 50) ?? 35,
  };

  const formState = {
    sourceTab: 'link',
    modelUrl: '',
    fileName: '',
    fileSizeBytes: 0,
    title: '',
    scaleMode: 'standard',
    standardScale: String(SITE_CONFIG.defaultScale || 50),
    customScaleInput: '1:33',
    mmInput: '',
    materialId: SITE_CONFIG.defaultMaterial || 'PLA',
    colorModeId: SITE_CONFIG.defaultColorMode || 'monocolor',
    swatchId: SITE_CONFIG.defaultSwatch || 'blanco-maqueta',
    quantity: 1,
    deadline: '',
    notes: '',
  };

  function getSelectedSwatch() {
    return (
      SITE_CONFIG.monocolorSwatches.find((s) => s.id === formState.swatchId) ??
      SITE_CONFIG.monocolorSwatches[0]
    );
  }

  function renderCalculatorOutputMarkup() {
    const scale = parseScaleInput(calcState.scaleDenominator);
    const mm = Number(calcState.modelMm);
    const hasValid = Boolean(scale) && Number.isFinite(mm) && mm > 0;

    const dimsForAdvisory = hasValid
      ? { heightMm: mm, widthMm: mm, depthMm: mm }
      : null;
    const advisory = getFdmAdvisory(dimsForAdvisory, formState.materialId);

    const readoutText = hasValid
      ? `${formatMmReadout(mm)} mm (${formatCmReadout(mm)} cm) en 1:${scale}`
      : 'Ingresá una escala y medida válidas';

    const realMetersText =
      hasValid && Number.isFinite(calcState.realMeters)
        ? `Equivale a ${calcState.realMeters.toFixed(2).replace('.', ',')} m reales`
        : 'Ingresá una medida en metros o milímetros';

    return `
      <div class="calc-readout-number">${escapeHtml(readoutText)}</div>
      <div class="calc-readout-meta mono">${escapeHtml(realMetersText)}</div>
      ${
        hasValid && advisory.level !== 'ok'
          ? `<div class="advisory-banner is-${escapeHtml(advisory.level)}" role="status">${escapeHtml(advisory.message)}</div>`
          : ''
      }
    `;
  }

  function renderScaleValueFieldMarkup() {
    if (formState.scaleMode === 'standard') {
      return `
        <label class="field__label" for="custom-scale-value">Escala</label>
        <select id="custom-scale-value" class="field__select">
          ${SITE_CONFIG.scales
            .map(
              (s) => `
              <option value="${s.value}" ${String(s.value) === String(formState.standardScale) ? 'selected' : ''}>
                ${escapeHtml(s.label)} — ${escapeHtml(s.tag)}
              </option>
            `,
            )
            .join('')}
        </select>
      `;
    }

    if (formState.scaleMode === 'custom') {
      return `
        <label class="field__label" for="custom-scale-value">Escala (1:X)</label>
        <input
          id="custom-scale-value"
          class="field__input mono"
          type="text"
          value="${escapeHtml(formState.customScaleInput)}"
          placeholder="Ej: 1:33, 40 o 125"
        />
      `;
    }

    return `
      <label class="field__label" for="custom-scale-value">Medida en mm</label>
      <input
        id="custom-scale-value"
        class="field__input"
        type="text"
        value="${escapeHtml(formState.mmInput)}"
        placeholder="Ej: 53 mm de alto"
      />
    `;
  }

  function renderSourcePanelMarkup() {
    if (formState.sourceTab === 'link') {
      return `
        <div class="field">
          <label class="field__label" for="custom-model-url">Link del modelo 3D</label>
          <input
            id="custom-model-url"
            class="field__input"
            type="url"
            value="${escapeHtml(formState.modelUrl)}"
            placeholder="https://... pegá el enlace del modelo"
          />
          <p class="field__hint">
            Podés pegar un link de <strong>MakerWorld</strong>, <strong>Printables</strong>,
            <strong>Thingiverse</strong>, <strong>Sketchfab</strong> o Google Drive.
          </p>
        </div>
      `;
    }

    return `
      <div class="field">
        <span class="field__label">Tu archivo (.stl, .3mf, .obj, .step, .skp)</span>
        <label class="file-drop" for="custom-file-input" id="custom-file-drop">
          <input
            id="custom-file-input"
            class="sr-only"
            type="file"
            accept=".stl,.3mf,.obj,.step,.stp,.skp,.3dm"
          />
          <strong>Elegí o arrastrá tu archivo 3D</strong>
          <span class="field__hint mono">.STL · .3MF · .OBJ · .STEP · .SKP · .3DM</span>
        </label>
        ${
          formState.fileName
            ? `
            <div class="file-selected" id="custom-file-selected">
              <span>
                <strong class="mono">${escapeHtml(formState.fileName)}</strong>
                <span class="mono"> (${escapeHtml(formatFileSize(formState.fileSizeBytes))})</span>
              </span>
              <button type="button" class="btn btn--ghost btn--sm" id="custom-file-clear">Quitar</button>
            </div>
          `
            : ''
        }
        <p class="field__hint">
          Guardamos el nombre del archivo en el pedido para que lo adjuntes cuando se abre WhatsApp.
        </p>
      </div>
    `;
  }

  function renderColorOptionsMarkup() {
    const activeMode =
      SITE_CONFIG.colorModes.find((c) => c.id === formState.colorModeId) ??
      SITE_CONFIG.colorModes[0];

    return `
      <div class="config-group">
        <span class="config-label">Color</span>
        <div class="color-mode-row" role="group" aria-label="Color">
          ${SITE_CONFIG.colorModes
            .map(
              (mode) => `
              <button
                type="button"
                class="pill ${mode.id === formState.colorModeId ? 'is-active' : ''}"
                data-color-mode="${escapeHtml(mode.id)}"
              >
                ${escapeHtml(mode.name)}
              </button>
            `,
            )
            .join('')}
        </div>
        ${
          formState.colorModeId === 'monocolor'
            ? `
            <div class="swatch-grid" role="group" aria-label="Color de maqueta">
              ${SITE_CONFIG.monocolorSwatches
                .map(
                  (swatch) => `
                  <button
                    type="button"
                    class="swatch-btn ${swatch.id === formState.swatchId ? 'is-active' : ''}"
                    data-swatch-id="${escapeHtml(swatch.id)}"
                  >
                    <span class="swatch-dot" style="background-color: ${escapeHtml(swatch.hex)}"></span>
                    <span>${escapeHtml(swatch.name)}</span>
                  </button>
                `,
                )
                .join('')}
            </div>
          `
            : `<p class="field__hint">${escapeHtml(activeMode.note)}</p>`
        }
      </div>
    `;
  }

  function render() {
    container.innerHTML = `
      <div class="container">
        <div class="section-header">
          <span class="section-eyebrow">Escalas y pedidos a medida</span>
          <h2 class="section-title">Calculadora de escala y modelos propios</h2>
          <p class="section-subtitle">
            Calculá cuánto mide cualquier elemento en tu maqueta —incluso en escalas no estándar— o mandanos tu modelo para cotizar.
          </p>
        </div>

        <div class="studio-grid">
          <article class="panel-card" aria-labelledby="calc-panel-title">
            <div class="config-group">
              <h3 id="calc-panel-title">Calculadora de escala</h3>
              <p class="field__hint">
                Pasá metros reales a milímetros o centímetros de maqueta en segundos (sirve para cualquier escala, como 1:33, 1:75 o 1:150).
              </p>
            </div>

            <div class="config-group">
              <span class="config-label">Ejemplos rápidos</span>
              <div class="calc-presets" id="calc-presets" role="group" aria-label="Referencias rápidas">
                ${CALC_PRESETS.map((preset) => {
                  const isMatch = Math.abs(Number(calcState.realMeters) - preset.meters) < 0.005;
                  return `
                    <button
                      type="button"
                      class="pill ${isMatch ? 'is-active' : ''}"
                      data-preset-meters="${preset.meters}"
                    >
                      ${escapeHtml(preset.label)}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="config-group">
              <span class="config-label">Elegí escala o escribí una libre</span>
              <div class="calc-presets" id="calc-scale-pills" role="group" aria-label="Escalas estándar">
                ${SITE_CONFIG.scales
                  .map(
                    (s) => `
                    <button
                      type="button"
                      class="pill ${Number(calcState.scaleDenominator) === s.value ? 'is-active' : ''}"
                      data-calc-scale="${s.value}"
                    >
                      ${escapeHtml(s.label)}
                    </button>
                  `,
                  )
                  .join('')}
              </div>
              <div class="custom-scale-row">
                <label class="field__label" for="calc-scale-input">Otra escala 1:</label>
                <input
                  id="calc-scale-input"
                  class="field__input mono"
                  type="text"
                  inputmode="decimal"
                  value="${escapeHtml(calcState.scaleDenominator ?? '')}"
                  placeholder="Ej: 33, 125, 40"
                />
              </div>
            </div>

            <div class="calc-inputs">
              <div class="field">
                <label class="field__label" for="calc-real-meters">Medida real (metros)</label>
                <input
                  id="calc-real-meters"
                  class="field__input mono"
                  type="number"
                  step="0.01"
                  min="0"
                  value="${escapeHtml(formatMetersInput(calcState.realMeters))}"
                  placeholder="Ej: 1.75"
                />
              </div>
              <div class="field">
                <label class="field__label" for="calc-model-mm">En maqueta (mm)</label>
                <input
                  id="calc-model-mm"
                  class="field__input mono"
                  type="number"
                  step="0.1"
                  min="0"
                  value="${escapeHtml(formatMmInput(calcState.modelMm))}"
                  placeholder="Ej: 35.0"
                />
              </div>
            </div>

            <div class="calc-output" id="calc-output">
              ${renderCalculatorOutputMarkup()}
            </div>

            <button
              type="button"
              class="btn btn--secondary btn--block"
              id="calc-apply-scale-btn"
            >
              Usar esta escala en pedido a medida
            </button>
          </article>

          <article class="panel-card" aria-labelledby="custom-panel-title">
            <div class="config-group">
              <h3 id="custom-panel-title">Pedido a medida</h3>
              <p class="field__hint">
                ¿Tenés un modelo propio o querés otra escala? Mandanos el link o tu archivo y lo cotizamos por WhatsApp.
              </p>
            </div>

            <form id="custom-order-form" class="config-group" novalidate>
              <div class="custom-tabs" role="tablist" aria-label="Cómo enviarnos tu modelo">
                <button
                  type="button"
                  role="tab"
                  class="${formState.sourceTab === 'link' ? 'is-active' : ''}"
                  aria-selected="${formState.sourceTab === 'link' ? 'true' : 'false'}"
                  data-source-tab="link"
                >
                  Pegar link de modelo
                </button>
                <button
                  type="button"
                  role="tab"
                  class="${formState.sourceTab === 'file' ? 'is-active' : ''}"
                  aria-selected="${formState.sourceTab === 'file' ? 'true' : 'false'}"
                  data-source-tab="file"
                >
                  Tengo mi archivo
                </button>
              </div>

              <div id="custom-source-container">
                ${renderSourcePanelMarkup()}
              </div>

              <div class="field">
                <label class="field__label" for="custom-title">¿Qué querés imprimir?</label>
                <input
                  id="custom-title"
                  class="field__input"
                  type="text"
                  value="${escapeHtml(formState.title)}"
                  placeholder="Ej: Escalera caracol o silla diseño propio"
                />
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label class="field__label" for="custom-scale-mode">Escala o medida</label>
                  <select id="custom-scale-mode" class="field__select">
                    <option value="standard" ${formState.scaleMode === 'standard' ? 'selected' : ''}>Escala estándar</option>
                    <option value="custom" ${formState.scaleMode === 'custom' ? 'selected' : ''}>Otra escala (1:X)</option>
                    <option value="mm" ${formState.scaleMode === 'mm' ? 'selected' : ''}>Medida en mm</option>
                  </select>
                </div>
                <div class="field" id="custom-scale-value-wrap">
                  ${renderScaleValueFieldMarkup()}
                </div>
              </div>

              <div id="custom-color-wrap">
                ${renderColorOptionsMarkup()}
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label class="field__label" for="custom-quantity">Cantidad</label>
                  <input
                    id="custom-quantity"
                    class="field__input"
                    type="number"
                    min="1"
                    step="1"
                    value="${escapeHtml(formState.quantity)}"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="custom-material">Material / resistencia</label>
                  <select id="custom-material" class="field__select">
                    ${SITE_CONFIG.materials
                      .map(
                        (mat) => `
                        <option value="${escapeHtml(mat.id)}" ${mat.id === formState.materialId ? 'selected' : ''}>
                          ${escapeHtml(mat.name)} ${mat.multiplier > 1 ? `(+${Math.round((mat.multiplier - 1) * 100)}%)` : ''}
                        </option>
                      `,
                      )
                      .join('')}
                  </select>
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label class="field__label" for="custom-deadline">Fecha de entrega (opcional)</label>
                  <input
                    id="custom-deadline"
                    class="field__input"
                    type="date"
                    value="${escapeHtml(formState.deadline)}"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="custom-notes">Notas (opcional)</label>
                  <textarea
                    id="custom-notes"
                    class="field__textarea"
                    rows="2"
                    placeholder="Ej: entrega para el viernes, o medida exacta"
                  >${escapeHtml(formState.notes)}</textarea>
                </div>
              </div>

              <div class="advisory-banner is-warning" id="custom-form-error" role="alert" hidden></div>

              <div class="form-actions">
                <button type="submit" class="btn btn--primary" id="custom-add-btn">
                  Sumar al pedido
                </button>
                <button type="button" class="btn btn--secondary" id="custom-whatsapp-btn">
                  Enviar por WhatsApp
                </button>
              </div>
            </form>
          </article>
        </div>
      </div>
    `;

    bindEvents();
  }

  function syncCalcUI({ skipRealInput = false, skipMmInput = false, skipScaleInput = false } = {}) {
    const scaleInputEl = container.querySelector('#calc-scale-input');
    const realInputEl = container.querySelector('#calc-real-meters');
    const mmInputEl = container.querySelector('#calc-model-mm');
    const outputEl = container.querySelector('#calc-output');

    if (!skipScaleInput && scaleInputEl) {
      scaleInputEl.value = calcState.scaleDenominator ? String(calcState.scaleDenominator) : '';
    }
    if (!skipRealInput && realInputEl) {
      realInputEl.value = formatMetersInput(calcState.realMeters);
    }
    if (!skipMmInput && mmInputEl) {
      mmInputEl.value = formatMmInput(calcState.modelMm);
    }

    container.querySelectorAll('[data-preset-meters]').forEach((btn) => {
      const meters = Number(btn.getAttribute('data-preset-meters'));
      const active =
        Number.isFinite(calcState.realMeters) && Math.abs(calcState.realMeters - meters) < 0.005;
      btn.classList.toggle('is-active', active);
    });

    container.querySelectorAll('[data-calc-scale]').forEach((btn) => {
      const scaleVal = Number(btn.getAttribute('data-calc-scale'));
      btn.classList.toggle('is-active', Number(calcState.scaleDenominator) === scaleVal);
    });

    if (outputEl) {
      outputEl.innerHTML = renderCalculatorOutputMarkup();
    }
  }

  function clearValidationError() {
    const errorEl = container.querySelector('#custom-form-error');
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = '';
    }
  }

  function showValidationError(message) {
    const errorEl = container.querySelector('#custom-form-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
    onToast?.(message, 'caution');
  }

  function buildCustomPayload() {
    const title = formState.title.trim();
    const modelUrl = formState.sourceTab === 'link' ? formState.modelUrl.trim() : '';
    const fileName =
      formState.sourceTab === 'file' && formState.fileName
        ? `${formState.fileName} (${formatFileSize(formState.fileSizeBytes)})`
        : '';
    const notes = formState.notes.trim();

    if (!title && !modelUrl && !fileName && !notes) {
      return {
        error:
          'Escribí qué pieza querés, pegá un link o elegí un archivo para poder cotizar.',
      };
    }

    const swatch = getSelectedSwatch();
    const basePayload = {
      title: title || (fileName ? `Archivo ${formState.fileName}` : 'Pieza a medida'),
      modelUrl,
      fileName,
      materialId: formState.materialId,
      colorModeId: formState.colorModeId,
      swatchId: formState.colorModeId === 'monocolor' ? swatch.id : 'multicolor-coordinar',
      swatchName:
        formState.colorModeId === 'monocolor' ? swatch.name : 'Varios colores a coordinar',
      quantity: Math.max(1, Math.floor(Number(formState.quantity) || 1)),
      deadline: formState.deadline.trim(),
      notes,
    };

    if (formState.scaleMode === 'standard') {
      const denom = parseScaleInput(formState.standardScale) || SITE_CONFIG.defaultScale || 50;
      basePayload.scaleDenominator = denom;
      basePayload.scaleInput = `1:${denom}`;
    } else if (formState.scaleMode === 'custom') {
      const rawCustom = formState.customScaleInput.trim();
      const denom = parseScaleInput(rawCustom);
      if (denom) {
        basePayload.scaleDenominator = denom;
        basePayload.scaleInput = `1:${denom}`;
      } else {
        basePayload.scaleInput = rawCustom || 'Escala especial a definir';
      }
    } else {
      basePayload.scaleDenominator = null;
      basePayload.scaleInput = 'Medida exacta en mm';
      basePayload.scaleLabel = 'Medida exacta en mm';
      basePayload.targetDimensionsMm = formState.mmInput.trim() || 'Medida a confirmar';
    }

    return { payload: basePayload };
  }

  function resetCustomForm() {
    formState.modelUrl = '';
    formState.fileName = '';
    formState.fileSizeBytes = 0;
    formState.title = '';
    formState.mmInput = '';
    formState.quantity = 1;
    formState.deadline = '';
    formState.notes = '';

    const sourceContainer = container.querySelector('#custom-source-container');
    if (sourceContainer) {
      sourceContainer.innerHTML = renderSourcePanelMarkup();
      bindSourcePanelEvents();
    }

    const titleEl = container.querySelector('#custom-title');
    if (titleEl) titleEl.value = '';

    const qtyEl = container.querySelector('#custom-quantity');
    if (qtyEl) qtyEl.value = '1';

    const deadlineEl = container.querySelector('#custom-deadline');
    if (deadlineEl) deadlineEl.value = '';

    const notesEl = container.querySelector('#custom-notes');
    if (notesEl) notesEl.value = '';

    if (formState.scaleMode === 'mm') {
      const scaleValEl = container.querySelector('#custom-scale-value');
      if (scaleValEl) scaleValEl.value = '';
    }

    clearValidationError();
  }

  function handleSelectedFile(file) {
    if (!file) return;
    formState.fileName = file.name;
    formState.fileSizeBytes = file.size || 0;
    if (!formState.title.trim()) {
      const cleanedName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      formState.title = cleanedName;
      const titleEl = container.querySelector('#custom-title');
      if (titleEl) titleEl.value = cleanedName;
    }
    const sourceContainer = container.querySelector('#custom-source-container');
    if (sourceContainer) {
      sourceContainer.innerHTML = renderSourcePanelMarkup();
      bindSourcePanelEvents();
    }
    clearValidationError();
  }

  function bindSourcePanelEvents() {
    const urlInput = container.querySelector('#custom-model-url');
    if (urlInput) {
      urlInput.addEventListener('input', (e) => {
        formState.modelUrl = e.target.value;
        clearValidationError();
      });
    }

    const fileInput = container.querySelector('#custom-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleSelectedFile(file);
      });
    }

    const dropZone = container.querySelector('#custom-file-drop');
    if (dropZone) {
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('is-dragover');
      });
      dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('is-dragover');
      });
      dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('is-dragover');
        const file = e.dataTransfer?.files?.[0];
        if (file) handleSelectedFile(file);
      });
    }

    const clearBtn = container.querySelector('#custom-file-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        formState.fileName = '';
        formState.fileSizeBytes = 0;
        const sourceContainer = container.querySelector('#custom-source-container');
        if (sourceContainer) {
          sourceContainer.innerHTML = renderSourcePanelMarkup();
          bindSourcePanelEvents();
        }
      });
    }
  }

  function bindScaleValueEvents() {
    const valEl = container.querySelector('#custom-scale-value');
    if (!valEl) return;
    if (formState.scaleMode === 'standard') {
      valEl.addEventListener('change', (e) => {
        formState.standardScale = e.target.value;
      });
    } else if (formState.scaleMode === 'custom') {
      valEl.addEventListener('input', (e) => {
        formState.customScaleInput = e.target.value;
      });
    } else {
      valEl.addEventListener('input', (e) => {
        formState.mmInput = e.target.value;
      });
    }
  }

  function bindColorEvents() {
    const colorWrap = container.querySelector('#custom-color-wrap');
    if (!colorWrap) return;

    colorWrap.querySelectorAll('[data-color-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.colorModeId = btn.getAttribute('data-color-mode') || 'monocolor';
        colorWrap.innerHTML = renderColorOptionsMarkup();
        bindColorEvents();
      });
    });

    colorWrap.querySelectorAll('[data-swatch-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        formState.swatchId = btn.getAttribute('data-swatch-id') || SITE_CONFIG.defaultSwatch;
        colorWrap.querySelectorAll('[data-swatch-id]').forEach((el) => {
          el.classList.toggle('is-active', el === btn);
        });
      });
    });
  }

  function bindEvents() {
    container.querySelectorAll('[data-preset-meters]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const meters = Number(btn.getAttribute('data-preset-meters'));
        if (!Number.isFinite(meters)) return;
        calcState.realMeters = meters;
        if (calcState.scaleDenominator) {
          calcState.modelMm = convertRealToScaleMm(meters, calcState.scaleDenominator) ?? 0;
        }
        syncCalcUI();
      });
    });

    container.querySelectorAll('[data-calc-scale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scaleVal = Number(btn.getAttribute('data-calc-scale'));
        if (!Number.isFinite(scaleVal) || scaleVal <= 0) return;
        calcState.scaleDenominator = scaleVal;
        if (Number.isFinite(calcState.realMeters) && calcState.realMeters >= 0) {
          calcState.modelMm = convertRealToScaleMm(calcState.realMeters, scaleVal) ?? 0;
        } else if (Number.isFinite(calcState.modelMm) && calcState.modelMm >= 0) {
          calcState.realMeters = convertScaleMmToRealMeters(calcState.modelMm, scaleVal) ?? 0;
        }
        syncCalcUI();
      });
    });

    const scaleInput = container.querySelector('#calc-scale-input');
    if (scaleInput) {
      scaleInput.addEventListener('input', (e) => {
        const parsed = parseScaleInput(e.target.value);
        calcState.scaleDenominator = parsed;
        if (parsed && Number.isFinite(calcState.realMeters) && calcState.realMeters >= 0) {
          calcState.modelMm = convertRealToScaleMm(calcState.realMeters, parsed) ?? 0;
        }
        syncCalcUI({ skipScaleInput: true });
      });
    }

    const realMetersInput = container.querySelector('#calc-real-meters');
    if (realMetersInput) {
      realMetersInput.addEventListener('input', (e) => {
        const raw = e.target.value;
        if (raw === '') {
          calcState.realMeters = NaN;
          calcState.modelMm = NaN;
          syncCalcUI({ skipRealInput: true });
          return;
        }
        const meters = Number(raw);
        if (!Number.isFinite(meters) || meters < 0) return;
        calcState.realMeters = meters;
        if (calcState.scaleDenominator) {
          calcState.modelMm = convertRealToScaleMm(meters, calcState.scaleDenominator) ?? 0;
        }
        syncCalcUI({ skipRealInput: true });
      });
    }

    const modelMmInput = container.querySelector('#calc-model-mm');
    if (modelMmInput) {
      modelMmInput.addEventListener('input', (e) => {
        const raw = e.target.value;
        if (raw === '') {
          calcState.modelMm = NaN;
          calcState.realMeters = NaN;
          syncCalcUI({ skipMmInput: true });
          return;
        }
        const mm = Number(raw);
        if (!Number.isFinite(mm) || mm < 0) return;
        calcState.modelMm = mm;
        if (calcState.scaleDenominator) {
          calcState.realMeters = convertScaleMmToRealMeters(mm, calcState.scaleDenominator) ?? 0;
        }
        syncCalcUI({ skipMmInput: true });
      });
    }

    const applyScaleBtn = container.querySelector('#calc-apply-scale-btn');
    if (applyScaleBtn) {
      applyScaleBtn.addEventListener('click', () => {
        const scale = parseScaleInput(calcState.scaleDenominator);
        if (!scale) {
          onToast?.('Ingresá una escala válida (por ejemplo 50 o 33) antes de aplicarla.', 'caution');
          scaleInput?.focus();
          return;
        }

        const isStandard = SITE_CONFIG.scales.some((s) => s.value === scale);
        if (isStandard) {
          formState.scaleMode = 'standard';
          formState.standardScale = String(scale);
        } else {
          formState.scaleMode = 'custom';
          formState.customScaleInput = `1:${scale}`;
        }

        const modeSelect = container.querySelector('#custom-scale-mode');
        if (modeSelect) modeSelect.value = formState.scaleMode;

        const scaleValueWrap = container.querySelector('#custom-scale-value-wrap');
        if (scaleValueWrap) {
          scaleValueWrap.innerHTML = renderScaleValueFieldMarkup();
          bindScaleValueEvents();
        }

        onToast?.(`Escala 1:${scale} cargada en el pedido a medida.`, 'success');
        container.querySelector('#custom-title')?.focus();
      });
    }

    container.querySelectorAll('[data-source-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.getAttribute('data-source-tab') || 'link';
        if (nextTab === formState.sourceTab) return;
        formState.sourceTab = nextTab;

        container.querySelectorAll('[data-source-tab]').forEach((btn) => {
          const isActive = btn === tabBtn;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });

        const sourceContainer = container.querySelector('#custom-source-container');
        if (sourceContainer) {
          sourceContainer.innerHTML = renderSourcePanelMarkup();
          bindSourcePanelEvents();
        }
      });
    });

    bindSourcePanelEvents();
    bindScaleValueEvents();
    bindColorEvents();

    const titleInput = container.querySelector('#custom-title');
    if (titleInput) {
      titleInput.addEventListener('input', (e) => {
        formState.title = e.target.value;
        clearValidationError();
      });
    }

    const scaleModeSelect = container.querySelector('#custom-scale-mode');
    if (scaleModeSelect) {
      scaleModeSelect.addEventListener('change', (e) => {
        formState.scaleMode = e.target.value;
        const scaleValueWrap = container.querySelector('#custom-scale-value-wrap');
        if (scaleValueWrap) {
          scaleValueWrap.innerHTML = renderScaleValueFieldMarkup();
          bindScaleValueEvents();
        }
      });
    }

    const materialSelect = container.querySelector('#custom-material');
    if (materialSelect) {
      materialSelect.addEventListener('change', (e) => {
        formState.materialId = e.target.value;
      });
    }

    const qtyInput = container.querySelector('#custom-quantity');
    if (qtyInput) {
      qtyInput.addEventListener('input', (e) => {
        const val = Math.floor(Number(e.target.value));
        formState.quantity = Number.isFinite(val) && val > 0 ? val : 1;
      });
    }

    const deadlineInput = container.querySelector('#custom-deadline');
    if (deadlineInput) {
      deadlineInput.addEventListener('change', (e) => {
        formState.deadline = e.target.value;
      });
    }

    const notesInput = container.querySelector('#custom-notes');
    if (notesInput) {
      notesInput.addEventListener('input', (e) => {
        formState.notes = e.target.value;
        clearValidationError();
      });
    }

    const form = container.querySelector('#custom-order-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const { payload, error } = buildCustomPayload();
        if (error) {
          showValidationError(error);
          container.querySelector('#custom-title')?.focus();
          return;
        }
        const added = addCustomItem(payload);
        resetCustomForm();
        onAdded?.(added);
      });
    }

    const waBtn = container.querySelector('#custom-whatsapp-btn');
    if (waBtn) {
      waBtn.addEventListener('click', () => {
        const { payload, error } = buildCustomPayload();
        if (error) {
          showValidationError(error);
          container.querySelector('#custom-title')?.focus();
          return;
        }
        const added = addCustomItem(payload);
        const url = buildWhatsAppUrl({ deadline: payload.deadline });
        resetCustomForm();
        onAdded?.(added, { viaWhatsApp: true });
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    }
  }

  render();

  return {
    applyScale(scaleDenominator) {
      const parsed = parseScaleInput(scaleDenominator);
      if (!parsed) return;
      calcState.scaleDenominator = parsed;
      calcState.modelMm = convertRealToScaleMm(calcState.realMeters, parsed) ?? 0;
      syncCalcUI();
    },
  };
}
