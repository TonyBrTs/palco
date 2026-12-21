# Palco — Plan Maestro de Producto Completo (6 Etapas)

> **Estado:** Plan para revisión y aprobación antes de modificar código.  
> **Principio rector:** Conservar todo lo que ya funciona y está verificado en Fase 1, elevando el diseño visual, la arquitectura y la operación a un producto de cine completo y profesional.

**Objetivo:** Convertir **Palco** en una plataforma integral de cine en Costa Rica (`CRC ₡`, zona horaria `America/Costa_Rica`) con diseño cinematográfico detallado, experiencia de cliente de 7 pantallas (Inicio, Cartelera, Película, Asientos 3D/2D, Comida, Pago Tarjeta/SINPE simulado, Confirmación y Mis Entradas con QR), panel administrativo/taquilla con roles, base de datos PostgreSQL en Supabase con RLS y pruebas completas de concurrencia, pagos y choques de horario.

**Stack:** Monorepo TypeScript (`@palco/shared`, `@palco/web`, `@palco/server`) · React 19 + Vite 6 + Tailwind CSS 4 + Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`) · Fastify 5 + WebSockets (`ws`) · Supabase (PostgreSQL 17 + Row Level Security + Auth para personal).

---

## 1. Diagnóstico del código actual (Qué se conserva y qué se amplía)

### Lo que funciona muy bien y SE CONSERVA
1. **Sala 3D fotorrealista (`apps/web/src/components/theater/`):**
   - `pbrMaterials.ts`: mapas PBR procedurales (tela tejida, cuero gastado, alfombra, nogal ahumado, fieltro acústico, AO de contacto).
   - `seatGeometry.ts`: geometrías esculpidas con bordes suaves, hundimiento del cojín, costuras, pliegues y variación determinista por butaca.
   - `TheaterScene3D.tsx`: iluminación guiada por pantalla, post-procesado `ACES_FILMIC` + bloom sutil + DoF + viñeta + grano fino, selección directa en 1 clic, colores claros (azul estándar, amarillo VIP, verde seleccionado, rojo no disponible) y vista 360° opcional (`Ver desde tu campo`) a 60 FPS.
2. **Mapa 2D accesible (`SeatMap2D.tsx`):** navegación con flechas del teclado, ARIA grid y respaldo automático si no hay WebGL.
3. **Motor transaccional y tiempo real (`apps/server/src/services/`, `ws/hub.ts`):**
   - Bloqueos atómicos de asientos, cálculo autoritativo de precios en `CRC` (`@palco/shared`), sincronización en vivo por WebSocket, códigos QR firmados con `HMAC-SHA256`, verificación de firma y `20/20` pruebas automatizadas pasando.

### Hallazgo importante sobre Supabase
- Los proyectos conectados actualmente en los MCP de Supabase (`expenses/incomes` en `supabase`, y `haizea-site` / `antera-web` en `supabase-vesper`) pertenecen a otros proyectos. **No se tocará ninguna tabla existente.**
- Para Palco se creará un esquema limpio con migraciones SQL + RLS (`supabase/migrations/`) orientado a un **proyecto dedicado de Supabase para Palco** (o mediante variables de entorno del proyecto que elijas).

### Reglas transversales (aplican a las 6 etapas)
- **Moneda y hora:** exclusivamente colones costarricenses (`CRC`, `₡`, sin decimales) y hora oficial de Costa Rica (`America/Costa_Rica`, UTC-6).
- **Retención de asientos:** actualizar `HOLD_TTL_SECONDS` de `420` (7 min) a **`480` (8 minutos)** exactos en `@palco/shared`, servidor y UI.
- **Integridad en servidor:** cero doble venta de asientos, cero traslape de funciones por sala (con margen de limpieza entre funciones), precios de boletos/combos y permisos de roles validados siempre en backend + base de datos.
- **Pagos simulados seguros:** métodos Tarjeta (simulada) y SINPE Móvil (simulado) claramente etiquetados como entorno de prueba; **nunca se almacenan números de tarjeta, CVV ni fechas de vencimiento**.
- **Calidad visual y accesibilidad:** cuerpo de texto mínimo `14px`, contraste WCAG AA (`>= 4.5:1`), navegación completa por teclado, preferencia **Reducir animaciones** (respetando `prefers-reduced-motion` + control manual), estados de carga/vacío/error en cada vista y rendimiento 3D adaptativo para celulares de gama media.

---

## 2. Plan de Entrega por Etapas (con aprobación al cierre de cada etapa)

### Etapa 1 — Diseño principal profesional y sistema de componentes
**Enfoque especial:** elevar el acabado visual general y el diseño principal de Palco a nivel editorial cinematográfico de alta gama (no una lista simple), estableciendo una base reutilizable para todo el sitio.

- **Archivos a actualizar / crear:**
  - Actualizar `DESIGN.md`, `apps/web/src/styles/tokens.css`, `apps/web/src/styles/index.css` (escala tipográfica `>= 14px`, superficies oscuras con profundidad, acentos dorados refinados, tokens de espaciado, radios, elevación y soporte `[data-reduced-motion="true"]` + `@media (prefers-reduced-motion: reduce)`).
  - Crear biblioteca de componentes UI en `apps/web/src/components/ui/`:
    - `Button.tsx` (primario dorado, secundario, fantasma, peligro, tamaños, estado `loading`),
    - `Card.tsx`, `Badge.tsx`, `Input.tsx`, `Select.tsx`, `Tabs.tsx`, `Modal.tsx`, `Skeleton.tsx`, `Alert.tsx`, `StepIndicator.tsx`.
  - Crear contexto de accesibilidad `apps/web/src/lib/preferences.tsx` (toggle persistente de **Reducir animaciones** accesible desde el encabezado/pie).
  - Mejorar `apps/web/src/components/Layout.tsx`: navegación cinematográfica completa (`Inicio`, `Cartelera`, `Mis entradas`, `Personal` + botón rápido de `Reducir animaciones`, menú móvil responsivo con drawer limpio, enlaces reales y footer detallado).
  - Crear componente de guía visual interna (opcional o verificado en `DESIGN.md`) y verificar contraste AA y responsive en celular, tableta y escritorio.
- **Entregable para tu aprobación:** nuevo lenguaje visual cinematográfico, navegación completa y biblioteca de componentes lista y verificada en móvil/tableta/escritorio.

---

### Etapa 2 — Inicio profesional, Cartelera completa y página de Película
**Enfoque especial:** construir una portada de cine impactante y detallada + descubrimiento rápido de funciones.

- **Archivos a actualizar / crear:**
  - Extender `@palco/shared` (`types.ts`, `schemas.ts`) y el catálogo semilla con metadatos reales de cartelera: `status` (`now_showing` | `coming_soon`), `featured`, `releaseDate`, `director`, `cast: string[]`, `trailerUrl` / tráiler reproducible en modal, `backdropKey`, `audioLanguages` (`Español`, `Subtitulada`, `Doblada`) y mejoras al generador de afiches de gran formato (`MoviePoster.tsx` + `MovieBackdrop.tsx`).
  - **1. Inicio (`apps/web/src/pages/HomePage.tsx`, ruta `/`):**
    - **Hero cinematográfico de película destacada:** fondo widescreen con iluminación degradada, póster/título editorial serif, metadatos, botones **Ver tráiler** (abre modal accesible con reproductor y cierre con `Escape`) y **Escoger asientos**, más accesos rápidos a las próximas funciones del día en `₡`.
    - **Carrusel / grilla de Estrenos en cartelera** con afiches grandes, etiquetas de formato (`2D`, `3D`, `IMAX`), idioma, duración y acceso directo a ficha o sala 3D.
    - **Sección "Próximamente"** con fecha estimada de estreno en Costa Rica, sinopsis y botón de tráiler.
    - **Bloque de experiencia Palco:** tarjetas editoriales destacando selección 3D en vivo, formatos disponibles y combos de dulcería.
  - **2. Cartelera (`apps/web/src/pages/CatalogPage.tsx`, ruta `/cartelera`):**
    - Afiches grandes, horarios en hora de Costa Rica, disponibilidad real de asientos, **buscador instantáneo** por título/género/reparto y filtros combinables por **fecha**, **formato** (`Todos`, `2D`, `3D`, `IMAX`) e **idioma** (`Todos`, `Subtitulada`, `Doblada`, `Español`).
  - **3. Película (`apps/web/src/pages/MovieDetailPage.tsx`, ruta `/pelicula/:slug`):**
    - Ficha completa con banner cinematográfico, modal de tráiler, sinopsis detallada, duración, clasificación, director, **reparto**, idiomas/formatos y bloque interactivo de **funciones agrupadas por día y formato** con enlace directo a la sala 3D.
- **Entregable para tu aprobación:** las 3 pantallas (`Inicio`, `Cartelera`, `Película`) funcionando con datos reales, filtros, buscador, modal de tráiler, estados de carga/vacío/error y diseño responsivo.

---

### Etapa 3 — Asientos (3D fluido en gama media, Mapa 2D, 8 minutos y resumen fijo)
- **Archivos a actualizar / crear:**
  - Actualizar `HOLD_TTL_SECONDS = 480` (8 minutos) en `packages/shared/src/pricing.ts` y mensajes de UI/tests.
  - Mejorar `apps/web/src/components/theater/TheaterScene3D.tsx` y `TheaterCanvasWrapper.tsx`:
    - **Modo adaptativo para celulares de gama media:** detección de dispositivo/preferencia `reducedMotion` para ajustar `dpr`, desactivar pases costosos (como DoF/multisampling alto) en GPU móvil manteniendo PBR, sombras y 60 FPS fluidos, y pausar transiciones suaves cuando el usuario activa *Reducir animaciones*.
    - Conservar intactos el realismo PBR, la selección directa en 1 clic, los colores acordados (azul libre, amarillo VIP, verde elegido, rojo ocupado, turquesa accesible) y la vista 360° opcional desde el asiento.
  - Mejorar `apps/web/src/pages/ShowtimeSeatPage.tsx`:
    - **Barra / panel de resumen fijo** (dock inferior compacto en móvil y barra/panel persistente en escritorio) con campos elegidos, contador en vivo de 8 minutos, subtotal en `₡`, interruptor `Sala 3D / Mapa 2D`, botón opcional `Ver desde tu campo` y botón directo **`Continuar a comida`** (con paso directo a pago si no desea combos).
- **Entregable para tu aprobación:** experiencia de asientos 3D + 2D refinada, con retención de 8 minutos, resumen fijo y fluidez verificada en escritorio y viewport móvil.

---

### Etapa 4 — Base de datos en Supabase (PostgreSQL + RLS), Comida, Pago y Mis Entradas
- **Base de datos y backend:**
  - Crear migraciones SQL en `supabase/migrations/`:
    - Tablas: `movies`, `halls`, `seats`, `showtimes`, `combos`, `seat_holds`, `reservations`, `reservation_seats`, `reservation_combos`, `staff_profiles` (enlazada a `auth.users` con rol `'admin' | 'taquilla'`).
    - Restricciones fuertes en PostgreSQL:
      - `UNIQUE (showtime_id, seat_id)` en `seat_holds` y `reservation_seats` (cero doble venta a nivel motor).
      - `EXCLUDE USING gist (hall_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` en `showtimes` (imposible crear horarios que se crucen en la misma sala, incluyendo 20 min de limpieza).
    - **Row Level Security (RLS)** habilitado en **todas** las tablas: lectura pública controlada de cartelera/combos/salas activas, escrituras administrativas restringidas por rol (`staff_profiles.role`), y operaciones críticas (apartar asiento, confirmar compra con combos, validar QR) ejecutadas vía funciones `SECURITY DEFINER` / servicio backend con llave de servicio + validación de JWT.
  - Crear capa de repositorio dual en `apps/server/src/db/` (adaptador **Supabase/PostgreSQL** cuando `SUPABASE_URL` está configurado + adaptador SQLite en memoria para pruebas rápidas sin depender de red, compartiendo exactamente las mismas reglas de dominio y validación).
- **Pantallas del cliente:**
  - **5. Comida (`apps/web/src/pages/ConcessionsPage.tsx`, ruta `/comida/:showtimeId`):**
    - Catálogo de combos opcionales (Combo Clásico, Combo Pareja, Nachos Supremos, Palomitas Grandes, Bebidas) en `₡`, cantidades con `+ / -`, resumen con temporizador de 8 minutos vigente y botón **"Omitir comida e ir a pago"** o **"Continuar al pago"**.
  - **6. Pago (`apps/web/src/pages/CheckoutPage.tsx`, ruta `/pago/:showtimeId`, conservando alias `/checkout/:showtimeId`):**
    - Resumen completo (entradas + tarifas + combos en `₡` recalculados por el servidor).
    - Datos del comprador (nombre, correo, teléfono opcional para SINPE).
    - Selector de método de pago **simulado claramente identificado**:
      - **Tarjeta (simulada):** vista de prueba sin almacenar número, CVV ni vencimiento.
      - **SINPE Móvil (simulado):** muestra número SINPE ficticio de prueba, monto exacto en `₡` y campo de referencia simulada.
    - Opción para probar pago rechazado conservando los 8 minutos de reserva.
  - **7. Confirmación y "Mis entradas" (`apps/web/src/pages/MyTicketsPage.tsx` ruta `/mis-entradas`, y `TicketPage.tsx` ruta `/entrada/:code`):**
    - Historial local seguro de compras realizadas en el dispositivo + buscador por código y correo (`POST /api/reservations/lookup`).
    - Pase digital con QR firmado, detalle de asientos + combos para retirar en dulcería, estado de validación (`Válida` / `Utilizada`) y botón Imprimir / Descargar QR.
- **Entregable para tu aprobación:** flujo completo de compra (Asientos -> Comida -> Pago Tarjeta/SINPE simulado -> Confirmación y Mis Entradas) persistido en Supabase PostgreSQL con RLS.

---

### Etapa 5 — Panel del Personal (Login, Roles, Administración, Taquilla, QR y Reportes)
- **Autenticación y roles (en servidor + Supabase):**
  - Inicio de sesión en `/admin/login` con sesiones firmadas/Supabase Auth y middleware estricto de autorización en el servidor (`requireRole('admin')`, `requireRole('admin', 'taquilla')`).
  - Roles:
    - **`admin`:** acceso total (películas, salas, funciones, precios, combos, taquilla, QR y reportes).
    - **`taquilla`:** acceso únicamente a venta rápida, validación de QR y resumen operativo del turno (el servidor rechaza con `403` cualquier intento de editar películas/salas/precios).
- **Módulos del panel (`apps/web/src/pages/admin/`):**
  1. **Películas:** crear/editar/activar películas (estreno o próximamente, reparto, tráiler, clasificación, idioma).
  2. **Salas:** crear/editar salas, configurar filas/columnas/pasillos/curvatura y marcar asientos estándar, VIP, accesibles o deshabilitados con previsualización.
  3. **Funciones y precios:** programar horarios en hora de Costa Rica con precios en `₡` y **detección automática de choques de horario** (muestra conflicto claro con la función que se traslapa + bloqueo en backend/BD).
  4. **Taquilla (venta rápida):** elegir función, seleccionar asientos libres y emitir entrada en mostrador en segundos (`Efectivo` / `Tarjeta` / `SINPE` simulado).
  5. **Validación de QR:** escáner por cámara (`BarcodeDetector` / lector compatible) + entrada manual de código `PLC-XXXXXX` que verifica la firma `HMAC-SHA256`, muestra película/asientos/combos y marca la entrada como **ingresada (`checked_in_at`)** impidiendo reuso.
  6. **Reportes:** tablero de ventas totales en `₡` (boletos vs dulcería), tasa de ocupación por sala y función, películas más vendidas y filtro por rango de fechas.
- **Entregable para tu aprobación:** panel de personal completo con login, roles verificados en servidor, gestión sin choques de horarios, taquilla, escáner QR y reportes.

---

### Etapa 6 — Pruebas automatizadas, optimización y publicación
- **Suite de pruebas (`packages/shared/test/`, `apps/server/test/` y verificación E2E en navegador):**
  - Reservas concurrentes (dos usuarios compitiendo por el mismo asiento -> uno gana, el otro recibe `409 Conflict`).
  - Expiración exacta a los 8 minutos y liberación automática en vivo.
  - Pago exitoso y pago rechazado (Tarjeta y SINPE simulados) + verificación de que **nunca se persisten datos de tarjeta**.
  - Validación en servidor de precios (boletos + combos), permisos por rol (`401`/`403`) y **choques de horarios** (mismo inicio, solapamiento parcial, margen de limpieza y salas distintas permitidas).
  - Validación de QR (válido, firma alterada, código inexistente, intento de doble ingreso).
  - Auditoría visual y de rendimiento E2E en escritorio, tableta y celular (incluyendo `Reducir animaciones`, teclado y 3D fluido).
- **Publicación:**
  - `.env.example` documentado, verificación de headers de seguridad y CORS, configuración de despliegue lista (Vercel para frontend + Supabase + backend desplegable) y guía paso a paso para publicar.
- **Entregable final:** reporte de pruebas en verde, auditoría de accesibilidad/rendimiento y proyecto listo para publicar.

---

## 3. Decisiones rápidas antes de comenzar la Etapa 1

1. **Proyecto de Supabase (para Etapa 4):** ¿Quieres que en la Etapa 4 creemos un proyecto nuevo exclusivo para `Palco` en tu organización de Supabase (`supabase-vesper`) o prefieres conectarlo a un proyecto que tú crees y nos pases las credenciales en `.env`?
2. **Estética de la portada (Etapa 1 y 2):** Vamos con **cine boutique de lujo oscuro** (carbón profundo `#0B0C10`, acento dorado cálido `#E0A44B`, tipografía editorial `Fraunces` + `Plus Jakarta Sans`, hero widescreen a pantalla completa con póster/tráiler y tarjetas detalladas). ¿Te parece bien esa dirección o prefieres algún matiz particular?
