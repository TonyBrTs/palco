# Palco — Diseño de Fase 1 (Selección de Campos en 3D y Boletería Base)

**Fecha:** 2026-12-20  
**Ubicación del proyecto:** `C:\Users\brts2\Desktop\Proyectos\palco`  
**Alcance:** Fase 1 (núcleo funcional sólido, preparado para crecer a Fase 2 sin rehacer la base).

---

## 1. Intención y Propósito

**Palco** es un sistema web de boletería de cine cuyo diferenciador principal es permitir que cada comprador elija sus campos (asientos) dentro de una sala en 3D sencilla, clara y rápida, viendo el ángulo real hacia la pantalla antes de confirmar su entrada.

El objetivo de la Fase 1 es construir una primera versión **bien hecha de extremo a extremo**: no un prototipo estático con datos falsos en el navegador, sino una aplicación full-stack real con reservas atómicas sin doble venta, sincronización en vivo entre usuarios, arquitectura de salas dirigida por datos y entradas digitales con código QR firmado.

### Separación de decisiones

- **Definido directamente por el cliente:**
  - Entrar a una fase de selección de campos en una sala 3D limpia y básica por ahora.
  - Recorrido completo pero básico para la Fase 1, avanzado paso a paso y bien construido.
  - Proyecto nuevo desde cero ubicado en `C:\Users\brts2\Desktop\Proyectos\palco`.
  - Moneda: **únicamente colones costarricenses (`CRC`, `₡`)**.
  - Aprobación del diseño completo ("Que sea en colones solamente y adelante").
- **Propuestas nuestras (aprobadas por el cliente):**
  - Nombre de producto `Palco` y dirección estética oscura cálida de sala de cine con acento dorado.
  - Stack monorepo TypeScript: React + Vite + Tailwind + Three.js (`@react-three/fiber` + `@react-three/drei`) en el frontend; Node.js + Fastify + WebSockets (`ws`) + SQLite en modo WAL en el backend.
  - Reglas concretas de reserva: bloqueo inmediato al elegir un campo, límite de 8 campos por compra, tiempo de retención de 7 minutos por sesión/función, pago simulado con opción de probar rechazo, 2 salas distintas precargadas, 5 películas de demostración con pósters editoriales locales y protección de acceso a la entrada digital mediante token opaco (`access_token`) o confirmación de código + correo.

---

## 2. Objetivos, No-Objetivos y Anti-Objetivos

### Objetivos (Fase 1)
1. **Flujo completo de compra:** Cartelera y horarios -> Selección de campos en sala 3D (con vista desde el campo y mapa 2D alternativo) -> Resumen y pago simulado -> Entrada digital con código QR único y consultable.
2. **Sala 3D limpia, fluida y útil:** Geometría procedural ligera con `InstancedMesh` (pantalla frontal iluminada, gradería en desnivel, pasillos, señalización de filas, asientos estándar/VIP/accesibles), cámara orbital con límites cómodos y modo **POV** ("Ver desde mi campo") mirando hacia la pantalla.
3. **Cero doble venta real:** Bloqueos temporales gestionados por el servidor con transacciones atómicas en SQLite (`BEGIN IMMEDIATE`), liberación automática al expirar y actualización en tiempo real vía WebSockets entre distintas pestañas o dispositivos.
4. **Base preparada para Fase 2:** Geometría de salas almacenada como datos en base de datos (lista para un futuro editor visual), interfaz de pago intercambiable (`PaymentProvider`), esquema SQL relacional migrable a PostgreSQL y código QR firmado con HMAC-SHA256 listo para un futuro escáner de taquilla.
5. **Experiencia pulida:** Responsivo en celular y escritorio, navegación por teclado (especialmente en vista 2D y formularios), contraste WCAG AA y estados completos de carga, vacío y error.

### No-Objetivos (diferidos a Fase 2 y Fase 3)
- Panel administrativo (CRUD de películas, funciones, precios o reportes).
- Editor visual de distribución de salas.
- Pasarela de pagos real (Stripe, Tilopay, MercadoPago, webhooks y reembolsos).
- Dulcería, combos y cupones de descuento.
- Cuentas de usuario, inicio de sesión, perfiles de empleados o programa de fidelidad.
- Aplicación de escáner con cámara para personal de taquilla (la Fase 1 sí expone el endpoint de verificación de firma QR para conectarlo en Fase 2).
- Regla de "no dejar un asiento suelto" (hueco huérfano) en selección de campos.
- Modelos 3D fotorrealistas pesados (GLTF de alta densidad o raytracing).
- Gestión multi-sucursal / multi-cine.

### Anti-Objetivos (lo que contaría como fallo aunque el código compile)
- Simular reservas solo en `localStorage` o estado en memoria sin persistencia ni control de concurrencia real.
- Permitir que dos pestañas o usuarios aparten o compren el mismo campo simultáneamente.
- Una escena 3D lenta, con cámara que atraviesa paredes/piso, o inutilizable en pantallas pequeñas.
- Botones o enlaces muertos en la navegación, falta de estados de error/carga/vacío, o textos/datos inventados presentados como métricas o reseñas reales.

---

## 3. Recorrido Funcional y Reglas de Negocio

### 3.1 Cartelera y Horarios (`/`)
- Muestra las películas activas cargadas en base de datos (5 películas de demostración con pósters gráficos locales en SVG/Canvas editorial para evitar enlaces externos rotos, clasificación, duración, género, idioma/subtítulos y sinopsis corta; sin reseñas ni estadísticas ficticias).
- Permite filtrar por **formato** (`Todos`, `2D`, `3D`, `IMAX`) y por **día** (hoy y los próximos 3 días, generados dinámicamente al inicializar la base de datos para que siempre haya funciones futuras).
- Cada película muestra sus funciones disponibles para el día elegido (hora, sala, formato, precio base y cantidad real de campos disponibles calculada en vivo).
- Al elegir una función se navega directamente a `/funcion/:showtimeId`.

### 3.2 Selección de Campos en 3D y 2D (`/funcion/:showtimeId`)

#### Salas precargadas (dirigidas por datos)
Para demostrar que el renderizador 3D y el mapa 2D leen cualquier sala desde base de datos:
1. **Sala 1 — Estándar (2D / 3D):** 8 filas (`A` a `H`), 12 columnas con pasillo central (6 izquierda + pasillo + 6 derecha), gradería escalonada. Fila `A` incluye 2 campos accesibles (silla de ruedas) + acompañantes; filas `G` y `H` son zona VIP (asientos más amplios y mayor precio).
2. **Sala 2 — Gran Formato (IMAX / 3D):** 9 filas (`A` a `I`), 14 columnas con leve curvatura en abanico hacia la pantalla, pasillos laterales/centrales y pantalla panorámica más ancha. Zona VIP en la franja superior central (`G` y `H`), zona accesible en fila `A`.

#### Visor 3D (Three.js + React Three Fiber)
- **Construcción procedural:** pantalla frontal con proyección sutil animada y luz ambiental suave hacia la sala, tarimas/escalones por fila, pasillos con guías luminosas cálidas en el piso, etiquetas de fila (`A`–`I`) visibles junto a los pasillos y butacas diferenciadas por geometría simple (estándar, VIP más ancha con reposabrazos, espacio accesible).
- **Rendimiento:** uso de `InstancedMesh` para los bloques repetitivos de asientos y geometrías limpias sin texturas pesadas.
- **Modos de cámara:**
  - **Vista Sala (Orbital):** ángulo elevado mirando hacia la sala y la pantalla. Controles suaves con límites estrictos de rotación vertical, horizontal y zoom para impedir atravesar paredes o el piso. Atajos rápidos de cámara: `General`, `Desde atrás`, `Desde frente`.
  - **Vista desde mi campo (POV):** se activa desde un botón cuando hay al menos un campo seleccionado (si hay varios, permite alternar entre ellos). Traslada suavemente la cámara a la altura de los ojos en ese campo mirando hacia el centro de la pantalla, con rotación limitada tipo giro de cabeza y un botón claro `Volver a la vista de sala`.
- **Interacción:** hover muestra código del campo, zona y precio; clic/toque aparta o libera el campo.
- **Alternar a Mapa 2D:** interruptor visible `Vista 3D` / `Mapa 2D` sincronizado con el mismo estado en tiempo real. El mapa 2D es totalmente navegable por teclado (`Tab`, flechas, `Enter`/`Space`) y sirve además como respaldo automático si el navegador no soporta WebGL.

#### Estados de campos y paleta semántica
Cada estado se distingue por color e ícono/leyenda en 2D y por color/altura en 3D:
- **Disponible Estándar:** gris pizarra neutro (`#3A4150`).
- **Disponible VIP:** borgoña sobrio (`#7C2D3E`).
- **Disponible Accesible:** azul limpio (`#3882C4`).
- **Tu selección (apartado por ti):** dorado cálido (`#E0A44B`), ligeramente realzado.
- **Apartado temporalmente (otra persona):** ámbar apagado/bloqueado, no seleccionable.
- **Ocupado (vendido):** carbón oscuro (`#1E1F24`), no seleccionable.

#### Reglas de bloqueo temporal (Hold) y concurrencia
- **Identidad de sesión sin login:** cada pestaña genera un `sessionId` (UUID v4 guardado en `sessionStorage`). Usar `sessionStorage` permite probar dos usuarios simultáneos simplemente abriendo dos pestañas del mismo navegador.
- **Momento del bloqueo:** cada clic en un campo disponible intenta apartarlo de inmediato en el servidor (`POST /api/showtimes/:id/holds`).
- **Duración fija del temporizador:** `7 minutos` (`420 segundos`) desde el primer campo apartado por esa sesión en esa función. Agregar un segundo campo reutiliza el mismo `expiresAt` para evitar acaparamiento indefinido.
- **Límite por compra:** máximo `8 campos` por sesión/orden.
- **Resolución de conflictos:** si dos sesiones solicitan el mismo campo al mismo tiempo, la transacción atómica en base de datos garantiza que solo una tenga éxito; la otra recibe `409 Conflict`, actualiza su mapa de inmediato y muestra un aviso claro (`"El campo F-07 acaba de ser apartado por otra persona"`).
- **Liberación:** al desmarcar un campo, pulsar `Cancelar selección` o vencer los 7 minutos (verificado en cada lectura/escritura y limpiado por un proceso periódico cada 5 segundos), el campo vuelve a estar disponible y el servidor notifica por WebSocket a todos los clientes conectados a esa función.

### 3.3 Resumen y Pago Simulado (`/checkout/:showtimeId`)
- Solo accesible si la sesión mantiene campos apartados vigentes; si el tiempo expiró, muestra aviso claro con botón para volver a la sala.
- Muestra temporizador sincronizado con `expiresAt` del servidor (recalculado contra la hora del servidor devuelta en la respuesta para evitar desfase del reloj local).
- Muestra película, fecha, hora, sala, formato y lista de campos con selector de tipo de entrada por asiento:
  - `General` (100% del precio del campo)
  - `Niño / Adulto Mayor` (80% del precio del campo)
- **Integridad de precios:** el servidor siempre recalcula el total en colones enteros (`Math.round`) a partir de `base_price_crc`, `price_multiplier` del campo y el multiplicador del tipo de entrada; nunca confía en totales enviados por el cliente.
- **Moneda (definido por el cliente):** **únicamente colones costarricenses (`CRC`, `₡`)**, formateados sin decimales (ej. `₡3,800`). Precios base de referencia: 2D `₡3,800`, 3D `₡4,500`, IMAX `₡5,500`, con multiplicadores estándar `1.0`, accesible `1.0` y VIP `1.5` (ej. VIP 2D `₡5,700`).
- **Datos del comprador:** nombre completo y correo electrónico (validación en frontend y backend).
- **Pago simulado (Fase 1):** formulario visual de prueba claramente etiquetado como `"Pago simulado de prueba"` con opción de confirmar normalmente o activar `"Simular tarjeta rechazada"` para verificar el flujo de error. Si el pago falla, los campos siguen apartados mientras el temporizador siga vigente para permitir reintentar.

### 3.4 Entrada Digital con QR (`/entrada/:code` y buscador `/entrada`)
- Al aprobarse el pago, el servidor crea la reserva definitiva, asigna un código legible (`PLC-XXXXXX`, alfanumérico sin caracteres ambiguos como `0/O/1/I`), un token opaco de acceso (`access_token`, 256 bits aleatorios), genera una firma `HMAC-SHA256` del boleto y emite el evento `seat:sold` por WebSocket.
- **Control de acceso real al boleto (decisión nuestra):** para que el código corto `PLC-XXXXXX` no permita adivinar entradas ajenas ni exponer datos del comprador o el QR firmado:
  - Justo al finalizar la compra, el comprador aterriza en `/entrada/:code?t=<accessToken>`, enlace directo que puede recargar o guardar.
  - Si alguien abre `/entrada/:code` sin token válido, la vista solicita confirmar el correo electrónico con el que se compró para desbloquear la entrada.
  - La ruta `/entrada` (enlazada desde el encabezado como `Buscar entrada`) permite recuperar cualquier boleto ingresando código de reserva + correo electrónico, lo cual valida la coincidencia y redirige a `/entrada/:code?t=<accessToken>`.
- La página `/entrada/:code` muestra el pase digital con todos los datos de la función, campos, comprador, monto y un **código QR real escaneable** (`v1:<code>:<showtimeId>:<hmac>`).
- Incluye botón **Imprimir / Guardar PDF** (con estilos `@media print` limpios para el boleto) y **Descargar código QR (PNG)**.
- El backend expone `GET /api/reservations/:code/verify?sig=...` para validar autenticidad de la firma QR sin exponer PII completa (devolviendo validez, estado, función y lista de códigos de campo, dejando lista la base para el escáner de taquilla de Fase 2).

---

## 4. Arquitectura Técnica

### 4.1 Estructura del Monorepo
Ubicación: `C:\Users\brts2\Desktop\Proyectos\palco` (npm workspaces, TypeScript estricto en todos los paquetes).

```text
palco/
  package.json               # Scripts raíz: dev, build, test, lint
  packages/
    shared/                  # Tipos compartidos, esquemas Zod, contratos WS y formateadores
  apps/
    server/                  # API REST (Fastify) + WebSocket (ws) + SQLite + Seed + Tests
    web/                     # React + Vite + Tailwind + Three.js (R3F/Drei) + Router
  docs/
    superpowers/specs/       # Este documento de diseño
  DESIGN.md                  # Tokens y guía visual de Palco
```

En desarrollo, un solo comando `npm run dev` en la raíz levanta el servidor backend (puerto `3001`) y el cliente Vite (puerto `5173` con proxy de `/api` y `/ws` hacia `3001`).

### 4.2 Modelo de Datos (SQLite WAL, migrable a PostgreSQL)
Se utiliza SQLite en modo `WAL` con claves foráneas activas (`PRAGMA foreign_keys = ON`) y transacciones `BEGIN IMMEDIATE` para serializar bloqueos de asientos con seguridad total.

- `movies`: `id`, `slug` (UNIQUE), `title`, `synopsis`, `genre`, `rating`, `duration_minutes`, `language`, `poster_key`, `release_year`
- `halls`: `id`, `code` (UNIQUE), `name`, `layout_json`, `rows_count`, `cols_count`
- `seats`: `id`, `hall_id`, `row_label`, `col_number`, `grid_x`, `grid_y`, `seat_type` (`standard` | `vip` | `accessible`), `price_multiplier`, `is_active`, `UNIQUE(hall_id, row_label, col_number)`
- `showtimes`: `id`, `movie_id`, `hall_id`, `starts_at`, `format` (`2D` | `3D` | `IMAX`), `base_price_crc` (entero en colones), `currency` (`'CRC'`)
- `seat_holds`: `id`, `showtime_id`, `seat_id`, `session_id`, `created_at`, `expires_at`, `UNIQUE(showtime_id, seat_id)`
- `reservations`: `id`, `code` (UNIQUE), `access_token` (UNIQUE), `showtime_id`, `buyer_name`, `buyer_email`, `total_crc` (entero en colones), `currency` (`'CRC'`), `payment_provider`, `payment_ref`, `qr_signature`, `status` (`confirmed` | `cancelled`), `created_at`
- `reservation_seats`: `id`, `reservation_id`, `showtime_id`, `seat_id`, `ticket_type` (`general` | `reduced`), `unit_price_crc` (entero en colones), `UNIQUE(showtime_id, seat_id)`

> **Nota sobre evolución a pagos reales:** aunque en Fase 1 el pago es simulado, el servicio de confirmación separa la validación del hold, la invocación al adaptador `PaymentProvider` y la confirmación atómica final (asegurando que si el hold expiró justo antes de confirmar, la operación falle de manera segura y no cree ventas duplicadas).

### 4.3 Contratos API y WebSocket
- `GET /api/health` — estado del servidor y reloj del servidor (`serverTime`).
- `GET /api/movies` — listado de películas con resumen de funciones próximas (`?date=YYYY-MM-DD&format=...`).
- `GET /api/movies/:slug` — detalle de película y funciones con conteo real de campos disponibles.
- `GET /api/showtimes/:id/seats` — detalle de función, geometría `layout_json` de la sala, lista de asientos con estado calculado (`available`, `mine`, `held`, `sold`, `disabled`), `serverTime` y `holdExpiresAt` de la sesión actual (enviada en header `X-Session-Id`).
- `POST /api/showtimes/:id/holds` — `{ sessionId, seatId }`: intenta apartar el campo atómicamente. Devuelve estado actualizado y `expiresAt`, o `409` si ya está apartado/vendido, o `400` si excede el límite de 8 campos.
- `DELETE /api/showtimes/:id/holds/:seatId` — libera un campo apartado por `sessionId`.
- `DELETE /api/showtimes/:id/holds` — libera todos los campos apartados por `sessionId` en esa función.
- `POST /api/reservations` — `{ showtimeId, sessionId, buyerName, buyerEmail, seats: [{ seatId, ticketType }], simulateFailure?: boolean }`: confirma compra y devuelve boleto completo con `accessToken` y QR payload.
- `POST /api/reservations/lookup` — `{ code, email }`: valida coincidencia de código y correo (insensible a mayúsculas) y devuelve `{ code, accessToken }` o `404` genérico si no coincide.
- `GET /api/reservations/:code` — devuelve el detalle completo del boleto y QR firmado únicamente si se entrega `access_token` válido (vía header `X-Reservation-Token` o query `?t=`); de lo contrario responde `403`.
- `GET /api/reservations/:code/verify?sig=...` — valida firma HMAC-SHA256 del QR (usando `PALCO_QR_SECRET` en entorno con clave de desarrollo local segura) y devuelve únicamente validez, estado, función y campos (sin correo del comprador).
- `WS /ws?showtimeId=:id` — canal por función que envía eventos `seats:updated` en tiempo real cuando cambian bloqueos, liberaciones, expiraciones o compras. Si la conexión cae, el cliente reconecta automáticamente y refresca el estado completo vía HTTP.

### 4.4 Datos Iniciales (Seed)
Al arrancar por primera vez (si la base de datos está vacía):
- Crea las 2 salas (`Sala 1` y `Sala 2`) con todos sus asientos.
- Crea 5 películas y funciones repartidas en hoy y los próximos 3 días.
- Pre-marca entre 8 y 18 campos ya ocupados (reservas semilla realistas) en las funciones iniciales para que al abrir una sala 3D el usuario vea inmediatamente la diferencia visual entre campos disponibles, VIP, accesibles y ocupados.

---

## 5. Dirección Visual y Estándares de Interfaz

- **Identidad:** marca tipográfica `PALCO` (sin inventar logotipo complejo).
- **Paleta (modo oscuro de sala de cine):**
  - Fondo base: `#0F0F11` (carbón profundo)
  - Superficies/tarjetas: `#18181C` y `#232329` con bordes sutiles `#2E2E36`
  - Acento principal: `#E0A44B` (dorado cálido de proyección) con texto oscuro `#12100C` sobre botones dorados
  - Texto principal: `#F4F1EA` y texto secundario `#B8B4AC` (cumpliendo contraste WCAG AA >= 4.5:1)
- **Tipografía:**
  - Títulos editoriales y cartelera: `Fraunces`
  - Interfaz y controles: `Plus Jakarta Sans`
  - Códigos de campo (`F-08`), horarios (`19:30`), temporizador (`06:42`) y códigos de reserva (`PLC-7K3M9Q`): `IBM Plex Mono` con `tabular-nums`
- **Navegación real sin enlaces muertos:** únicamente `PALCO` (`/`), `Cartelera` (`/`) y `Buscar entrada` (`/entrada`).
- **Estados obligatorios:** carga (esqueletos/indicadores claros), vacío (sin funciones para el filtro), error (función inexistente, conexión perdida con reconexión automática, conflicto de asiento, pago rechazado, WebGL no disponible).

---

## 6. Verificación y Criterios de Aceptación

Antes de dar por terminada la Fase 1 se verificarán:
1. **Pruebas automatizadas del backend:**
   - Concurrencia: dos solicitudes paralelas para el mismo campo -> exactamente 1 éxito y 1 `409 Conflict`.
   - Límite de 8 campos por sesión.
   - Expiración automática de holds tras superar TTL (liberando el campo para otra sesión).
   - Confirmación de reserva con recálculo de precios en servidor y fallo simulado de pago sin liberar los holds vigentes.
   - Verificación válida e inválida (manipulada) de firma HMAC del código QR.
   - Control de acceso al boleto: `GET /api/reservations/:code` rechaza solicitudes sin token válido (`403`) y `POST /api/reservations/lookup` desbloquea únicamente con código + correo correctos.
2. **Compilación estricta:** TypeScript y build de producción sin errores en `shared`, `server` y `web`.
3. **Verificación en navegador real:** recorrido completo en escritorio y móvil (cartelera -> filtros -> sala 3D -> órbita -> POV desde un campo -> cambio a mapa 2D -> sincronización en vivo con 2 pestañas abiertas -> pago rechazado -> pago aprobado -> entrada digital con QR -> búsqueda en `/entrada`), sin errores en consola.

---

## 7. Decisiones Dejadas al Implementador

Quedan a criterio técnico durante la implementación siempre que cumplan lo anterior:
- Elección exacta del driver SQLite para Node 22 (`node:sqlite` nativo o `better-sqlite3`, priorizando instalación limpia sin fallos de compilación nativa en Windows).
- Diseño exacto de las geometrías 3D procedurales (proporciones de butacas, iluminación ambiental y animación sutil de pantalla), manteniendo fluidez y estética sobria.
- Arte gráfico local de los 5 pósters de demostración en estilo editorial de cine.
- Detalles internos de organización de hooks, stores y estilos CSS/Tailwind.
