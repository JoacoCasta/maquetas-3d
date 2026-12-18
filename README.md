# Taller de Impresión 3D para Maquetas

Catálogo web simple para estudiantes de arquitectura y diseño:

- **Catálogo a escala** (`1:200` a `1:10` + escalas personalizadas) con precios orientativos en ARS y descuentos por cantidad (`10% OFF` desde 3 uds., `18% OFF` desde 6 uds.).
- **Calculadora de escala** bidireccional (`metros reales ↔ mm / cm en maqueta`) para cualquier escala estándar o no estándar (`1:33`, `1:75`, `1:150`, etc.).
- **Pedidos a medida** por link o archivo propio (`.stl`, `.3mf`, `.obj`, `.step`, `.skp`) enviados directo por **WhatsApp**.

## Cómo editar tu WhatsApp, nombre y precios

Abrí [`src/config/siteConfig.js`](src/config/siteConfig.js) y modificá:

1. `whatsappNumber`: poné tu número real con código de país sin `+` ni espacios (ej: `5491112345678`).
2. `isPlaceholderContact`: cambialo de `true` a `false` para ocultar el aviso de número de prueba.
3. `brandName` y `location`: tu nombre comercial y zona de retiro.
4. `scales`, `materials` y `volumeDiscounts`: multiplicadores si querés ajustar precios.

Para editar productos, precios base o fotos, modificá [`src/data/catalog.js`](src/data/catalog.js).

## Carpeta privada del taller (`workshop/`)

La carpeta `workshop/` (con los links reales de origen por `[SKU]` en `sources-manifest.json` y la guía técnica en `GUIA-TALLER.md`) está incluida en `.gitignore` para **no publicarse en el repositorio público ni en la web**.

## Comandos

```bash
npm install
npm run dev      # servidor local de desarrollo
npm run build    # genera dist/ listo para publicar
```

## Publicación en GitHub Pages

El sitio compilado (`dist/`) se publica en la rama `gh-pages` del repositorio público en GitHub Pages. Cada vez que actualices `src/config/siteConfig.js` o `src/data/catalog.js`, corré `npm run build` y volvé a subir el contenido de `dist/` a `gh-pages`.
