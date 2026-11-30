# EquityLens — Cloudflare Pages

Plataforma pública de análisis fundamental de empresas estadounidenses, con datos estructurados de SEC EDGAR.

## Qué incluye
- Buscador de compañías por ticker o nombre.
- Backend serverless en Cloudflare Pages Functions (`/api/search` y `/api/company/:cik`).
- Datos de formularios 10-K: ingresos, resultado operativo y neto, activos, pasivos, efectivo y deuda cuando están disponibles.
- Cálculos transparentes de crecimiento, márgenes y deuda/activos.
- Evolución de ingresos, fuentes SEC y estados de carga/error.
- Diseño adaptable a móvil y escritorio.

## Publicar gratis en Cloudflare Pages con GitHub
1. Descomprimí este ZIP. La carpeta `cloudflare-equitylens` contiene el proyecto.
2. Creá un repositorio nuevo en GitHub, por ejemplo `equitylens`.
3. Subí **el contenido de esta carpeta** a la raíz del repositorio (index.html debe quedar en la raíz, no dentro de otra carpeta).
4. En Cloudflare Dashboard: **Workers & Pages → Create → Pages → Connect to Git**.
5. Elegí el repositorio `equitylens`.
6. Framework preset: **None**. Build command: dejalo vacío. Build output directory: `.`.
7. Guardá y desplegá. Cloudflare detecta automáticamente la carpeta `functions/` y crea las rutas API.
8. Abrí el dominio `*.pages.dev` que te asigne Cloudflare y probá `AAPL`.

No hace falta configurar variables, API keys, base de datos ni pagar un proveedor financiero para esta primera versión.

## Probar localmente (opcional)
Necesitás Node.js y Wrangler:

```bash
npx wrangler pages dev .
```

## Endpoints
- `GET /api/search?q=AAPL`
- `GET /api/company/320193`

## Fuente y limitaciones
Los datos proceden de SEC EDGAR (`www.sec.gov` y `data.sec.gov`). La cobertura inicial es de emisores estadounidenses con información disponible en US-GAAP. Algunos datos pueden faltar o tener etiquetas distintas, en especial para emisores IFRS. Se usan formularios anuales 10-K, no cotizaciones en tiempo real. No es asesoramiento financiero.

La API pública de SEC tiene políticas de acceso y límites de uso razonable. Este proyecto cachea respuestas para reducir solicitudes; si el tráfico crece, revisá las políticas de SEC y la necesidad de una capa de caché más robusta.
