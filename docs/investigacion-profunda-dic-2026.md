# Investigación profunda — dic-2026

Pasada externa cruzada con los cuellos de botella de ScanGo (concurrencia en
serverless, bundles sin build step, calidad visual verificable, WhatsApp/media).
Cada fuente fue **verificada por fetch** en esta pasada; lo que no se pudo
confirmar va etiquetado `[NO VERIFICADO]` en vez de citarse como hecho.

## 1. Concurrencia: claims atómicos en Postgres

**Fuentes verificadas**

- PostgreSQL Global Development Group — *13.3. Explicit Locking* (docs vigentes PG19, ©1996–2026). https://www.postgresql.org/docs/current/explicit-locking.html
- PostgreSQL Global Development Group — *13.2. Transaction Isolation* y *13.4. Data Consistency Checks at the Application Level* (PG19). https://www.postgresql.org/docs/current/transaction-iso.html · https://www.postgresql.org/docs/current/applevel-consistency.html
- Martin Kleppmann — *How to do distributed locking*, 08-02-2016. https://www.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- Supabase — *Database functions* (s. f.). https://supabase.com/docs/guides/database/functions
- `[NO VERIFICADO]` https://supabase.com/docs/guides/database/transactions devolvió 404 en la pasada.

**Afirmaciones que aplican**

- Los advisory locks de Postgres son de nivel transacción (se liberan solos), evitan bloat y sirven para serializar por clave lógica —exactamente el `(local, fecha)` de la RPC 011 de reservas. `FOR UPDATE` bloquea las filas hasta el fin de la transacción; hay que adquirir locks en orden consistente para evitar deadlocks.
- `SERIALIZABLE` emula ejecución serial pero exige reintentos ante fallos `40001`; `READ COMMITTED` no alcanza para reglas «contar y decidir» complejas. Traducción: la decisión de cupo debe vivir en **una sola sentencia en la DB** (RPC), nunca en lógica por réplica.
- Kleppmann: un lock distribuido sin *fencing token* monótono verificado por el recurso es inseguro ante pausas/relojes/red (leases que vencen con el proceso vivo). Para correctitud recomienda BD con garantías transaccionales y tokens de fencing. Nuestro patrón ya vigente (`stateAt` como versión de estado en la RPC 012 de winback, UPDATE condicional bajo row-lock) es ese fencing en versión de estado: el perdedor ve 0 filas y re-clasifica.
- Idempotencia por `id` dentro del claim (retry no duplica) es el comportamiento de la 011 y debe repetirse en `claim_pickup_slot`.

**Decisión que esto habilita:** `claim_pickup_slot` = función `SECURITY DEFINER` con advisory lock por `(restaurant_id, slot)`, re-conteo de activas del documento actual, append en la misma sentencia; degradación honesta a la verificación in-request si la RPC no está aplicada. Sin locks en memoria de aplicación como única garantía.

## 2. Bundles gigantes sin build step

**Fuentes verificadas**

- MDN / Mozilla — *`@layer` CSS at-rule* (modificado 20-04-2026). https://developer.mozilla.org/en-US/docs/Web/CSS/@layer
- Ilya Grigorik / web.dev — *Render-blocking CSS*, 31-03-2014. https://web.dev/articles/critical-rendering-path/render-blocking-css
- Google Chrome — *Eliminate render-blocking resources* (Lighthouse). https://developer.chrome.com/docs/lighthouse/performance/render-blocking-resources
- Houssein Djirdeh & Jeremy Wagner / web.dev — *Reduce JavaScript payloads with code splitting* (s. f.). https://web.dev/articles/reduce-javascript-payloads-with-code-splitting
- `[NO VERIFICADO]` https://web.dev/articles/render-blocking-resources devolvió 404; se usaron las URLs canónicas anteriores.

**Afirmaciones que aplican**

- `@layer` ordena la cascada sin importar especificidad **una vez fijado el orden de capas**; pero los estilos **sin capa siempre ganan** a los de capas nombradas. Sirve para ordenar base/tema/utilidades — y es riesgoso al migrar: nuestras reglas grouped sin capa pisarían una base en capas si no se migran juntas. `@layer` **no** reduce descarga ni parseo.
- Por defecto el CSS bloquea el render hasta construir el CSSOM, y el navegador **descarga todos los CSS enlazados** igual. Con 49 temas en un solo archivo de 457 KB, el móvil paga descarga+parseo de temas que no usa: el recorte real es un `<link>` por tema inyectado por SSR (`/m/:slug` ya inyecta head tags server-side), no media queries.
- Lighthouse/Coverage distinguen CSS crítico de no usado: la medición debe preceder al split (presupuesto + coverage por tema antes de partir).
- Code-splitting JS: menos payload inicial baja parse/compile/ejecución en el hilo principal (INP). Sin bundler, el equivalente es `import()` dinámico para lo que no es crítico del primer paint (wizard, ticket USB, stories pesadas) en vez del barrel estático actual.

## 3. Calidad visual verificable

**Fuentes verificadas**

- W3C — *Web Content Accessibility Guidelines (WCAG) 2.2*, Recomendación 12-12-2024. https://www.w3.org/TR/WCAG22/ · entendimiento de 1.4.3: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- Kelley Gordon / Nielsen Norman Group — *Visual Hierarchy in UX: Definition*, 17-01-2021. https://www.nngroup.com/articles/visual-hierarchy-ux-definition/
- Kelley Gordon / NN/g — *5 Principles of Visual Design in UX*, 01-03-2020 (revisado 01-09-2026). https://www.nngroup.com/articles/principles-visual-design/
- `[NO VERIFICADO]` https://www.nngroup.com/articles/visual-hierarchy/ devolvió 404 (la URL vigente es la de `/visual-hierarchy-ux-definition/`).
- Microsoft / Playwright — *Visual comparisons* (©2026). https://playwright.dev/docs/test-snapshots

**Afirmaciones que aplican**

- WCAG AA: texto normal ≥ 4.5:1, texto grande (≥18pt o ≥14pt negrita) ≥ 3:1, **sin redondeo** (4.499 no cumple). Es exactamente el umbral de nuestro guard `test-theme-visual-qa`.
- La jerarquía nace de contraste + escala + agrupación; el color solo no basta (daltonismo), y atenuar texto secundario bajándole el contraste es la trampa inversa: se agrupa por proximidad/región común, no se apaga el texto.
- Playwright compara con `toHaveScreenshot()` (pixelmatch, threshold por defecto 0,2) pero el render varía por SO/versión/hardware: baselines solo en el mismo entorno, ocultar dinámicos (relojes, stock derivado, ETA) y separar por plataforma. Para demos con fotos y datos vivos, **asertar contraste medido + láminas para ojo humano** es más robusto que píxeles exactos.

## 4. WhatsApp Cloud API y media

**Fuentes primarias verificadas (Meta)**

- *Template fundamentals*. https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
- *Pricing on the WhatsApp Business Platform*. https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- *Messaging Limits*. https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits
- *WhatsApp webhooks*. https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview
- *Media* (referencia Cloud API). https://developers.facebook.com/docs/whatsapp/cloud-api/reference/media
- Supabase — *Storage Image Transformations*. https://supabase.com/docs/guides/storage/image-transformations

**Afirmaciones que aplican**

- Fuera de la ventana de servicio (24 h) solo salen **plantillas** aprobadas: `utility` (pedido listo, recordatorio de reserva), `marketing` (cupón de recupero), `authentication`. Revisión automática hasta ~24 h; opt-in del usuario requerido.
- Límites de mensajería **por portfolio** (no por número): 250 usuarios únicos/24 h al crear; 2.000 verificando el negocio o enviando 2.000 con alta calidad en 30 días; luego escalado automático 10.000/100.000/ilimitado. Verificado por fetch directo en esta pasada.
- Webhooks: payload máx. 3 MB; si el endpoint no responde 200, Meta reintenta con frecuencia decreciente hasta 7 días, con posibles duplicados y fuera de orden → procesar por `timestamp` y progresión de estados (`sent → delivered → read`), nunca revertir.
- Media: imagen JPEG/PNG/WebP ≤5 MB, video MP4 ≤16 MB, documento ≤100 MB; el media ID expira (API 30 días) y la URL de descarga dura 5 min. Las fotos de platos actuales entran holgadas para mensajes.
- Precio: desde 01-07-2025 se cobra por mensaje entregado según categoría×mercado, con tiers de volumen en utility/authentication. **Importe exacto en USD para Uruguay/Rest-of-LatAm: `[NO VERIFICADO]`** (la página enlaza CSVs de rate cards).
- Supabase Storage transformations (resize/calidad on-the-fly) son de plan **Pro o superior**; en Free no se puede depender de ellas → el recorte de fotos de plato, si se hace, es en subida (cliente/uploads) o con transformaciones propias fuera de Storage.

## Síntesis aplicada (una línea por frente)

- **Concurrencia:** el claim vive en Postgres en una sentencia (advisory lock + UPDATE condicional + versión de estado como fencing); la réplica nunca decide sola.
- **Bundles:** `@layer` ordena, no adelgaza; el peso se corta sirviendo solo el tema del local vía SSR, medido antes con coverage.
- **Visual:** contraste asertado por umbral exacto WCAG + láminas para juicio humano; píxeles exactos solo en entorno controlado y sin dinámicos.
- **WhatsApp:** plantillas utility/marketing aprobadas, límites por portfolio desde 250, webhooks idempotentes por timestamp; precio exacto local `[NO VERIFICADO]` hasta leer las rate cards.
