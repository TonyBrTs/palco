# Auditoría UX y de Usabilidad — PALCO Cinema

**Fecha:** 2026-12-23  
**Alcance evaluado:** Frontend completo de PALCO (`apps/web/src/`) — Página principal y cartelera, programación y filtros, asistente de compra en 5 pasos, selector de butacas 3D/2D, recuperación de boletos, pase digital QR, navegación/pie de página y consola `/admin`.  
**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + UX de reserva de cine en **PC y móvil**.

---

## 1. Resumen Ejecutivo y Puntuación por Heurística

PALCO cuenta con una base visual sobresaliente (identidad editorial nítida, alto contraste WCAG AA, objetivos táctiles de 44 px en la mayoría de controles, actualización en tiempo real vía WebSocket y fallback automático de WebGL a 2D). Sin embargo, la auditoría reveló **fricciones críticas en el modelo mental de compra**, **inconsistencias entre la vista 3D y el mapa 2D**, y **brechas de retroalimentación táctil en móvil** que afectan directamente la conversión y la confianza del usuario.

| # | Heurística de Nielsen | Puntuación | Hallazgos (Alta / Media / Baja) | Diagnóstico rápido |
|---|---|---:|:---:|---|
| **H1** | Visibilidad del estado del sistema | **7.0 / 10** | 2 Alta · 2 Media | Buenos cronómetros y estados de cupo; falla al clicar pósters de cartelera (cambio invisible arriba) y falta feedback táctil/carga al tocar butacas en 3D. |
| **H2** | Relación entre el sistema y el mundo real | **6.0 / 10** | 2 Alta · 2 Media | Excelente localización CR (`₡`, UTC-6), pero el CTA `"Escoger función"` salta a un horario oculto, hay jerga (`POV`, `HOLD`) y Dulcería desaparece en el boleto. |
| **H3** | Control y libertad del usuario | **5.5 / 10** | 2 Alta · 2 Media | Mayor fricción estructural: pedir datos personales (Paso 1) antes de ver asientos, pérdida silenciosa de holds al salir y botón Atrás destruye el wizard. |
| **H4** | Consistencia y estándares | **6.5 / 10** | 1 Alta · 2 Media · 1 Baja | Conflicto grave de color entre 3D (azul = disponible) y 2D (gris = disponible, azul = silla de ruedas); mezcla de términos (`campos`/`asientos`/`butacas`). |
| **H5** | Prevención de errores | **6.5 / 10** | 2 Alta · 2 Media | Paso 2 permite pedir más entradas que butacas libres; precios individuales en Paso 3 no cuadran con el subtotal con descuento. |
| **H6** | Reconocimiento antes que recuerdo | **6.5 / 10** | 1 Alta · 3 Media | Saturación de overlays 3D en móvil + selección "a ciegas" sin código visible; precios 2D solo en `title` (invisible en móvil); falta copiar código QR. |
| **H7** | Flexibilidad y eficiencia de uso | **6.5 / 10** | 1 Alta · 3 Media | Excelente navegación por teclado 2D; pero butacas de 28×32 px + zoom con `transform: scale()` recortan el mapa 2D en móvil; sin recenter/zoom en 3D. |
| **H8** | Diseño estético y minimalista | **8.0 / 10** | 0 Alta · 2 Media · 1 Baja | Heurística mejor lograda; únicamente penalizada por duplicación de encabezados, relojes y tarjetas de resumen en el asistente 3D/móvil. |
| **H9** | Reconocer, diagnosticar y recuperarse de errores | **6.5 / 10** | 2 Alta · 2 Media | Buen fallback WebGL y recuperación `HOLD_EXPIRED`; pero falta validación inline por campo (`aria-invalid`), doble disparo de `onExpired` y taps mudos en 3D. |
| **H10** | Ayuda y documentación | **6.5 / 10** | 0 Alta · 2 Media · 1 Baja | Buen directorio en Footer; falta pista inicial de gestos en la sala 3D y criterio de edad/identificación para tarifa reducida (-20%). |
| | **Promedio Global** | **6.55 / 10** | **13 Alta · 22 Media · 3 Baja** | **Base estética y técnica fuerte; mejoras acotadas elevan drásticamente la conversión.** |

---

## 2. Top 5 Quick Wins de Mayor Impacto (Implementación Inmediata sin Inflar la UI)

Estos 5 ajustes eliminan las fricciones más visibles y costosas para el comprador en PC y móvil, con cambios mínimos y sin agregar ruido visual:

1. **Alinear el CTA del Hero y el clic en pósters de "En cartelera"** (`EditorialHero.tsx`, `CatalogPage.tsx`, `MovieEditorialCard.tsx`)
   - **Problema:** `"Escoger función"` en el Hero salta directo a `/funcion/:id` de un horario no mostrado, y tocar un póster en `NowShowing` cambia el Hero fuera de pantalla sin feedback visible.
   - **Acción:** Hacer que el clic en póster desplace y despliegue los horarios de esa película (`handleJumpToMovieSchedule`), y en el Hero etiquetar el CTA con la próxima hora/formato exactos (o desplazar directamente a `#programacion`) y renombrar `"Ver detalles"` a `"Ver horarios"`.
2. **Sincronizar colores semánticos 3D ↔ 2D, españolizar etiquetas y cuadrar precios con descuento en Paso 3** (`SeatMap2D.tsx`, `ShowtimeSeatPage.tsx`)
   - **Problema:** Disponible es azul en 3D y gris en 2D (mientras azul en 2D es silla de ruedas); las etiquetas `"HOLD"` y `"POV"` son jerga en inglés; y las listas de Paso 3 muestran `seat.priceCrc` sin descuento mientras el subtotal sí descuenta 20%.
   - **Acción:** Usar `--seat-standard` (`#2E5A88`) para disponibles en `SeatMap2D`, mostrar precios en la leyenda 2D, cambiar `"HOLD"`/`"POV"` a `"RES"`/`"Ver vista"`, y listar `lineItems` con `unitPriceCrc` real en el drawer 3D y sidebar 2D.
3. **Añadir feedback inmediato + micro-guía en la Sala 3D y eliminar overlays/relojes duplicados** (`ShowtimeSeatPage.tsx`, `TheaterScene3D.tsx`)
   - **Problema:** En móvil no hay hover, así que tocar una butaca (libre u ocupada) no muestra qué código se tocó ni si está cargando/ocupada; además el logo/sala y `HoldTimerBanner` se duplican sobre el 3D (y disparan `onExpired` dos veces).
   - **Acción:** Emitir un chip compacto efímero al tocar cualquier butaca (libre, cargando u ocupada), mostrar una pista descartable de 1 línea cuando `mySeats.length === 0`, eliminar el badge redundante `PALCO. | Sala` y el segundo `HoldTimerBanner` en Paso 3, y mostrar `"Reconectando..."` en móvil cuando caiga el WebSocket.
4. **Limitar Paso 2 al cupo real de la sala, agregar validación inline por campo y pulir recuperación de entradas** (`BookingStepsPanels.tsx`, `TicketLookupPage.tsx`, `TicketPage.tsx`)
   - **Problema:** Paso 2 permite pedir 6 entradas aunque solo queden 2 asientos libres (callejón sin salida en Paso 3); los formularios no marcan campos inválidos; `TicketLookupPage` rechaza códigos sin prefijo `PLC-` y `TicketPage` no tiene botón para copiar el código.
   - **Acción:** Topar `TicketsStepPanel` al mínimo entre `MAX_SEATS_PER_ORDER` y asientos disponibles reales; añadir `aria-invalid` + error por campo en `UserStepPanel`; auto-prefijar `PLC-` y auto-enfocar correo en `TicketLookupPage`; agregar botón `"Copiar código"` en `TicketPage`.
5. **Corregir zoom/tamaño táctil del Mapa 2D y sincronizar el historial del navegador en el wizard** (`SeatMap2D.tsx`, `ShowtimeSeatPage.tsx`)
   - **Problema:** En móvil, los asientos 2D de Sala 3 miden 28×32 px y `transform: scale()` recorta bordes y superpone las últimas filas sobre los botones de zoom; además, pulsar "Atrás" en el navegador abandona todo el flujo y libera los asientos sin aviso.
   - **Acción:** Reemplazar `transform: scale()` por una variable CSS de tamaño de celda (mínimo 36–40 px con scroll suave y `origin-top-left`) y sincronizar `draft.step` con `?step=N` para que el gesto/botón Atrás retroceda al paso anterior del wizard.

> **Recomendación estructural de siguiente fase (H3):** Evaluar mover la captura de **Nombre y Correo (Paso 1)** al paso final (**Confirmación y Pago**) o después de elegir butacas, de modo que pulsar `"Escoger asiento"` en la cartelera lleve de inmediato a ver la sala 3D/2D y los cupos disponibles sin un muro de formulario previo.

---

## 3. Evaluación Detallada por Heurística

### H1: Visibilidad del estado del sistema

#### H1.1 — Clic en afiches de "En cartelera" actualiza el Hero fuera de pantalla sin feedback visible
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/CatalogPage.tsx:177-187`, `apps/web/src/components/home/MovieEditorialCard.tsx:43-48`
- **Impacto (PC y móvil):** Cuando el usuario desplaza hasta `NowShowing` y toca un póster, `handleSelectNowShowingMovie` solo actualiza `selectedMovieSlug` (cambiando el Hero que quedó 600–860 px arriba) y expande su fila en la programación más abajo. En el viewport visible apenas cambia un borde delgado y una etiqueta `"Destacada"`, generando la sensación de que el clic no hizo nada.
- **Fix mínimo:** Unificar el clic de la tarjeta para invocar `handleJumpToMovieSchedule(movie)` (desplazando directamente a los horarios de esa película) o agregar un scroll suave hacia el Hero/programación.

#### H1.2 — Ausencia de estado de carga y feedback táctil al seleccionar butacas en la vista 3D
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:338-393, 684-708`, `apps/web/src/components/theater/TheaterScene3D.tsx:995-1019`
- **Impacto (PC y móvil, crítico en móvil):** Mientras `pendingSeatId !== null`, el manejador ignora nuevos clics (L339), pero en la vista panorámica 3D no se muestra ningún indicador de carga. En pantallas táctiles tampoco existe hover previo, por lo que al tocar una butaca el usuario no recibe confirmación inmediata del código (`F7`), tipo ni precio sin abrir el drawer.
- **Fix mínimo:** Reutilizar la banda flotante superior (`L684-708`) para mostrar estado activo (`"Apartando F7..."`) durante la petición y una confirmación breve de ~2.5 s (`"F7 agregado · ₡4,200"` o `"F7 liberado"`).

#### H1.3 — Indicador de estado WebSocket oculto en móvil y tablet
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:619-633`
- **Impacto (Móvil / Tablet):** El badge `"En vivo"` / `"Reconectando"` tiene `hidden lg:inline-flex`. Si un usuario en móvil pierde conectividad temporalmente, nunca se entera de que el mapa dejó de recibir actualizaciones en tiempo real.
- **Fix mínimo:** Mantener oculto `"En vivo"` en móvil para conservar espacio, pero mostrar siempre una píldora de alerta compacta (`"Reconectando..."`) en todos los tamaños de pantalla cuando `socketState !== 'connected'`.

#### H1.4 — Porcentaje inconsistente en progreso móvil (`0%` vs `12%`) y `aria-live` invasivo en cronómetros
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepHeader.tsx:68, 138-140, 203-205, 267-275`, `apps/web/src/components/theater/HoldTimerBanner.tsx:47-48`
- **Impacto (Móvil y lectores de pantalla):** En Paso 1, el texto indica `0%` mientras la barra dibuja `12%` (`Math.max(12, progressPercent)`). Además, `aria-live="polite"` sobre el contenedor del contador obliga a los lectores de pantalla a leer el reloj cada segundo sin parar.
- **Fix mínimo:** Calcular `progressPercent = (currentStep / BOOKING_STEPS.length) * 100` (20%–100%) y retirar `aria-live="polite"` del ticker por segundo, anunciando únicamente hitos clave (inicio del apartado y último minuto).

---

### H2: Relación entre el sistema y el mundo real

#### H2.1 — CTA `"Escoger función"` en el Hero salta directamente a un horario no informado y `"Ver detalles"` lleva a horarios
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/home/EditorialHero.tsx:132-150`, `apps/web/src/pages/CatalogPage.tsx:117-136, 230-239`
- **Impacto (PC y móvil):** El botón principal promete `"Escoger función"`, pero realmente omite la elección y abre `/funcion/${nextShowtime.id}` sin haber mostrado qué día, hora, sala ni formato se escogió. Paralelamente, `"Ver detalles"` no abre detalles sino que desplaza a la programación.
- **Fix mínimo:** Etiquetar el CTA primario con la función real si es compra rápida (ej. `"Comprar · Hoy 5:00 p. m. (IMAX)"`) y el secundario como `"Ver todos los horarios"`, o hacer que el primario desplace directamente a la fila de horarios de esa película.

#### H2.2 — Términos en inglés y siglas técnicas (`HOLD`, `POV`, `NOW SHOWING`, `SCREENING SCHEDULE`) en interfaz en español
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/theater/SeatMap2D.tsx:281`, `apps/web/src/pages/ShowtimeSeatPage.tsx:782, 972`, `apps/web/src/components/home/NowShowing.tsx:31`, `apps/web/src/components/home/ScreeningSchedule.tsx:71`, `apps/web/src/components/home/PalcoExperience.tsx:7, 13, 19, 38`
- **Impacto (PC y móvil):** Un comprador promedio de cine en Costa Rica no necesariamente asocia `"Vista POV"` / `"POV"` con "ver la pantalla desde mi asiento", ni `"HOLD"` en una celda de 7 px con "apartado por otra persona".
- **Fix mínimo:** Sustituir `"Vista POV"`/`"POV"` por `"Ver vista"`/`"Ángulo"`, `"HOLD"` por un ícono de reloj o `"RES"`, y unificar etiquetas editoriales al español si se busca máxima claridad para todo público.

#### H2.3 — Desconexión en Paso 4 (Dulcería): el total suma alimentos que luego no se cobran ni aparecen en el boleto digital
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepsPanels.tsx:327, 415-427, 596-598, 618-633`, `apps/web/src/pages/ShowtimeSeatPage.tsx:439-448`, `apps/web/src/pages/TicketPage.tsx:220-326`
- **Impacto (PC y móvil):** En Paso 4 el sidebar suma entradas + dulcería como `"Total estimado"`, pero en Paso 5 excluye los snacks del pago y al confirmar `api.createReservation` no envía ni guarda `concessions`. Al llegar al boleto QR, el pedido de dulcería desaparece por completo.
- **Fix mínimo:** Separar claramente en el sidebar de Paso 4 `"Entradas (pago en línea)"` y `"Dulcería (referencia / pago en barra)"` y aclarar el flujo desde la descripción superior (o incluir los combos en el resumen visual del boleto).

#### H2.4 — Jerga de ingeniería y control de simulación expuestos al comprador final
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/home/PalcoExperience.tsx:22`, `apps/web/src/pages/TicketPage.tsx:323`, `apps/web/src/components/booking/BookingStepsPanels.tsx:636-657`
- **Impacto (PC y móvil):** Frases como `"QR firmado criptográficamente"` y el checkbox prominente `"Simular tarjeta rechazada"` rompen la inmersión de compra real.
- **Fix mínimo:** Usar copy natural (`"QR verificado para acceso rápido en taquilla"`) y plegar `"Simular tarjeta rechazada"` dentro de un `<details>` discreto (`"Opciones de demo"`).

---

### H3: Control y libertad del usuario

#### H3.1 — Muro de formulario (Nombre y Correo) antes de poder ver asientos o entrar a la sala 3D
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/booking/bookingTypes.ts:9-15, 79-87`, `apps/web/src/pages/ShowtimeSeatPage.tsx:249-254, 1117-1133`, `apps/web/src/components/home/ShowtimeItem.tsx:137, 214`
- **Impacto (PC y móvil):** El botón en la programación dice `"Escoger asiento"`, pero bloquea el paso 3 (`maxReachableStep = 1`) hasta que el usuario ingrese nombre y correo. En la experiencia estándar de cine, las personas primero revisan si hay buenos asientos disponibles antes de entregar sus datos.
- **Fix mínimo:** Reordenar el flujo a `Entradas → Asientos → Alimentos → Datos y Pago` (o permitir explorar la sala 3D/2D desde el inicio y validar Nombre/Correo únicamente antes de confirmar el pago).

#### H3.2 — Liberación silenciosa de butacas y pérdida total del borrador al navegar fuera sin confirmación
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:88-110, 578-597, 1069-1075`, `apps/web/src/components/layout/Header.tsx:36-40, 55-96`
- **Impacto (PC y móvil):** Un clic accidental en el logo `PALCO.`, `"Cartelera"` o `"Volver a cartelera"` desmonta `ShowtimeSeatPage`, ejecuta `api.releaseAllHoldsOnExit` + `resetSessionId()` y borra todo el progreso sin preguntar. Además, en la vista 3D de pantalla completa no existe un enlace directo de regreso a la cartelera.
- **Fix mínimo:** Pedir confirmación ligera cuando `mySeats.length > 0` antes de abandonar la ruta (y activar advertencia `beforeunload` si hay asientos apartados), y ofrecer una salida discreta a cartelera desde la vista 3D.

#### H3.3 — El botón "Atrás" del navegador/móvil abandona toda la compra en vez de volver al paso anterior
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:58, 270-275`
- **Impacto (Móvil principalmente):** El estado `draft.step` no se refleja en la URL ni en el historial. En iOS/Android, el gesto natural de deslizar atrás desde el Paso 3 o 4 saca al usuario a `/` y destruye sus asientos apartados.
- **Fix mínimo:** Sincronizar `draft.step` con `?step=1..5` usando `useSearchParams` (pushing history entry al avanzar) para que Atrás navegue al paso previo.

#### H3.4 — Acciones destructivas sin confirmación en `/admin` (eliminar funciones y películas)
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/AdminPage.tsx:167-199, 773-785, 864-876`
- **Impacto (PC y móvil — Administradores):** Mientras cancelar una reserva exige confirmación modal (`L1077-1117`), `"Eliminar"` en Funciones y Películas ejecuta `DELETE` de inmediato con un solo clic accidental.
- **Fix mínimo:** Reutilizar el modal de confirmación existente antes de llamar a `deleteShowtime` y `deleteMovie`.

---

### H4: Consistencia y estándares

#### H4.1 — Inconsistencia crítica de colores semánticos entre la vista 3D y el Mapa 2D
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/theater/TheaterScene3D.tsx:53, 77`, `apps/web/src/pages/ShowtimeSeatPage.tsx:718, 993`, `apps/web/src/components/theater/SeatMap2D.tsx:28-48, 144-179`, `apps/web/src/styles/tokens.css:76-82`
- **Impacto (PC y móvil):** En 3D, las butacas disponibles estándar son **azules (`#64A3E8` / `#2b5685`)** y accesibles **turquesa (`#52C7D6`)**. En 2D, las disponibles cambian a **gris (`#6E6D68`)** — color culturalmente asociado a deshabilitado — y **azul (`#156BA6`)** pasa a significar Silla de Ruedas. Además se alternan 4 sustantivos distintos (`campos`, `asientos`, `butacas`, `espacios`).
- **Fix mínimo:** Aplicar `--seat-standard` (`#2E5A88`, borde `#64A3E8`) a las butacas estándar disponibles en `SeatMap2D.tsx:47, 146` y `--seat-accessible` (`#1E6F7A`, borde `#52C7D6`) a accesibles, logrando paridad 1:1 con 3D. Estandarizar el sustantivo principal (ej. `asientos` o `butacas`).

#### H4.2 — Inconsistencia de CTAs entre Header Desktop/Móvil y ruta heredada `/checkout/:showtimeId`
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/layout/Header.tsx:103, 113`, `apps/web/src/App.tsx:42`, `apps/web/src/pages/CheckoutPage.tsx:1-346`, `apps/web/src/pages/TicketLookupPage.tsx:48-105`
- **Impacto (PC y móvil):** El botón rojo del Header dice `"Comprar entradas"` en PC y `"Horarios"` en móvil aunque ejecuta la misma acción. Además, `CheckoutPage.tsx` sigue expuesta en `/checkout/:showtimeId` con tokens legacy y un flujo distinto al wizard actual.
- **Fix mínimo:** Homogeneizar etiquetas de navegación y redirigir `/checkout/:showtimeId` hacia `/funcion/:showtimeId` para evitar flujos divergentes.

#### H4.3 — Enlace `"Ver sala 3D"` en `/admin` abre el Paso 1 (Usuario) en lugar de la sala 3D
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/AdminPage.tsx:767-772`
- **Impacto (PC y móvil — Administradores):** El administrador hace clic en `"Ver sala 3D"` esperando inspeccionar la ocupación visual de la sala, pero aterriza en el formulario de datos del comprador.
- **Fix mínimo:** Permitir modo de inspección rápida (`/funcion/:id?vista=3d`) o cambiar la etiqueta a `"Abrir función"`.

#### H4.4 — Etiqueta inconsistente para la preferencia de animaciones
- **Severidad:** `Baja`
- **Archivo y líneas:** `apps/web/src/components/layout/MobileMenu.tsx:119` (`"Movimiento reducido"`) vs `apps/web/src/components/layout/Footer.tsx:230` (`"Reducir animaciones"`)
- **Impacto (Móvil):** Dos nombres diferentes para el mismo interruptor.
- **Fix mínimo:** Usar `"Reducir animaciones"` en ambos componentes.

---

### H5: Prevención de errores

#### H5.1 — Paso 2 permite elegir más entradas que los asientos realmente disponibles en la función
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepsPanels.tsx:144-152, 197, 235`, `apps/web/src/pages/ShowtimeSeatPage.tsx:324-336`
- **Impacto (PC y móvil):** Si solo quedan 2 butacas libres, el usuario puede seleccionar hasta `MAX_SEATS_PER_ORDER` en Paso 2 y luego quedar bloqueado en Paso 3 porque `"Continuar"` exige completar `targetTicketCount`.
- **Fix mínimo:** Calcular `availableCount = data.seats.filter((s) => s.status === 'available' || s.status === 'mine').length` y limitar el máximo seleccionable a `Math.min(MAX_SEATS_PER_ORDER, availableCount)`, mostrando un aviso claro cuando la sala tenga pocos espacios.

#### H5.2 — Descuadre aritmético visible entre el precio por asiento y el Subtotal en Paso 3 cuando hay tarifa reducida
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:200-236, 949-983, 1033-1035, 1185-1217`
- **Impacto (PC y móvil):** Si el usuario elige 1 General y 1 Niño/Adulto Mayor (-20%), el drawer 3D (L962) y sidebar 2D (L1195) muestran `seat.priceCrc` (tarifa general completa) en cada fila, pero el `Subtotal` suma `lineItems` (con el 20% descontado). La suma visual no coincide con el total y tampoco se indica qué asiento recibió el descuento (importante si combina VIP + Estándar).
- **Fix mínimo:** Iterar sobre `lineItems` en ambas listas de Paso 3 para mostrar `item.unitPriceCrc` y una micro-etiqueta del tipo de tarifa asignada.

#### H5.3 — Validación rígida del código `PLC-` en búsqueda de entradas
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/TicketLookupPage.tsx:18-24`, `apps/web/src/components/layout/Footer.tsx:50-59`
- **Impacto (PC y móvil):** Si un comprador escribe solo `7K3M9Q` (o pega con espacios) en el Footer o en `/entrada`, el regex estricto rechaza la consulta aunque la intención sea inequívoca.
- **Fix mínimo:** Limpiar espacios/guiones y anteponer automáticamente `PLC-` cuando se ingresen exactamente 6 caracteres válidos del alfabeto de reserva.

#### H5.4 — `CreateShowtimeForm` no previene fechas pasadas ni envío con catálogo vacío
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/admin/AdminForms.tsx:27-59, 142-149, 203-209`
- **Impacto (PC — Admin):** Permite elegir fechas/horas anteriores al momento actual e intentar enviar con `movieId = 0` si aún no existen películas.
- **Fix mínimo:** Agregar atributo `min` al input `datetime-local`, validar `Date.parse(startsAtIso) > Date.now()` y deshabilitar envío si `movies.length === 0 || halls.length === 0`.

---

### H6: Reconocimiento antes que recuerdo

#### H6.1 — Saturación del visor 3D en móvil y selección "a ciegas" sin códigos visibles en butacas
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:576-709, 712-900`, `apps/web/src/components/theater/TheaterScene3D.tsx:506-509`
- **Impacto (Móvil):** Entre el `BookingStepHeader` compacto, 2 bloques flotantes arriba-izquierda, 2 botones apilados arriba-derecha, la leyenda y el dock inferior de 2 filas, el área útil del lienzo 3D queda muy comprimida en pantallas de 375–390 px. Además, las butacas 3D no tienen etiqueta de número visible y móvil carece de hover, por lo que el usuario selecciona sin ver el código de butaca.
- **Fix mínimo:** Compactar el overlay superior en una sola fila en móvil, mover la leyenda 3D a un popover ligero o dentro del drawer en `< sm`, y mostrar un chip persistente breve con el último asiento tocado y su código (`E8 · Estándar · ₡4,200`) + acción rápida `"Ver vista"`.

#### H6.2 — Precios de butacas Estándar vs VIP ocultos en tooltips `title` del Mapa 2D (invisibles en táctil)
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/theater/SeatMap2D.tsx:144-179, 256`
- **Impacto (Móvil y teclado):** El precio de cada asiento solo vive en `title="..."`. En móvil no se puede hacer hover, así que el usuario no sabe cuánto cuesta VIP vs Estándar antes de tocar.
- **Fix mínimo:** Incluir el precio unitario en la leyenda del Mapa 2D (`Disponible · ₡4,200`, `VIP · ₡6,300`), replicando el patrón útil que ya tiene el drawer 3D (`ShowtimeSeatPage.tsx:994-1000`).

#### H6.3 — Pestañas de fecha en Programación no indican disponibilidad antes de clicar
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/home/ScreeningFilters.tsx:54-90`
- **Impacto (PC y móvil):** El usuario debe hacer clic en cada día (`Hoy`, `Mañana`, `Mié`, `Jue`) para descubrir si tiene funciones en el formato seleccionado.
- **Fix mínimo:** Mostrar el conteo de funciones por fecha (o atenuar las pestañas con `0` funciones para el filtro actual).

#### H6.4 — Falta botón de copia rápida del código de reserva en el Pase Digital
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/TicketPage.tsx:210-217`
- **Impacto (Móvil y PC):** Si el comprador desea compartir o anotar `PLC-XXXXXX` rápidamente, debe seleccionar texto manualmente.
- **Fix mínimo:** Agregar un botón compacto `"Copiar"` junto a `reservation.code` con confirmación visual `"Copiado"`.

---

### H7: Flexibilidad y eficiencia de uso

#### H7.1 — Butacas de 28×32 px en salas anchas 2D y recorte/desbordamiento al usar zoom (`transform: scale`)
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/theater/SeatMap2D.tsx:138-140, 182-190, 303-327`
- **Impacto (Móvil):** En Sala 3 (`totalCols > 14`), las butacas miden `h-8 w-7` (28×32 px), muy por debajo de los 44 px recomendados para toque preciso. Al usar `"Acercar"` (`115%` / `130%`), `transform: scale()` con `transformOrigin: 'top center'` escala fuera del flujo del DOM, recortando las columnas izquierdas en el scroll horizontal y haciendo que las últimas filas invadan la barra de controles de zoom.
- **Fix mínimo:** Escalar el tamaño real de celda vía variable CSS (`--seat-w`/`--seat-h`) con `overflow-x-auto` limpio (sin `transform: scale()`), asegurando un tamaño táctil cómodo en móvil y un botón `"100%"` para restablecer.

#### H7.2 — Filas de programación colapsadas por defecto obligan a múltiples clics para comparar horarios
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/CatalogPage.tsx:67`, `apps/web/src/components/home/MovieScheduleRow.tsx:108-111`
- **Impacto (PC y móvil):** Quien busca qué ver a las 7:00 p. m. ve solo `"Desde 5:00 p. m."` en cada película colapsada y debe abrir cada acordeón manualmente.
- **Fix mínimo:** Mostrar en la fila colapsada la lista resumida de horas disponibles del día (ej. `5:00 p. m. · 7:30 p. m. · 9:45 p. m.`) o expandir automáticamente todas cuando haya ≤ 4 películas visibles.

#### H7.3 — Sin forma rápida de recentrar la cámara 3D ni zoom acotado en salas grandes
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/theater/TheaterScene3D.tsx:1108-1215`, `apps/web/src/pages/ShowtimeSeatPage.tsx:744-767`
- **Impacto (PC y móvil):** Si el usuario panea demasiado hacia un lateral en Sala 3, volver a pulsar el botón del ángulo activo (`viewAngle === angle.id`) no recentra la cámara porque el `useEffect` depende solo de `viewAngle`. Tampoco existe zoom (rueda/pinch) para acercarse a filas específicas.
- **Fix mínimo:** Incrementar un contador `cameraResetTick` al volver a tocar el ángulo activo para recentrar la cámara suavemente, y evaluar zoom acotado con rueda/pinch.

#### H7.4 — Falta auto-foco en el campo de correo cuando el usuario llega desde el Footer con `?code=...`
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/TicketLookupPage.tsx:9-10, 81-89`
- **Impacto (PC y móvil):** Tras escribir el código en el Footer y enviar, el usuario llega a `/entrada?code=PLC-...` con el código precargado pero debe clicar manualmente el input de correo.
- **Fix mínimo:** Aplicar `autoFocus` al input `#lookup-email` cuando `searchParams.get('code')` venga relleno.

---

### H8: Diseño estético y minimalista

#### H8.1 — Elementos redundantes sobre el lienzo 3D y reloj duplicado en Paso 3
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:534-546, 588-615, 937-941, 1088-1099, 1173-1177`
- **Impacto (PC 1366×768 y móvil):** En 3D, `PALCO. | Sala` (L588-596) duplica la marca y la sala encima del canvas, reduciendo visibilidad de las filas traseras. Además, `HoldTimerBanner` repite en el drawer 3D y sidebar 2D el mismo cronómetro ya visible en `BookingStepHeader`.
- **Fix mínimo:** Remover el badge decorativo `PALCO. | Sala` del overlay 3D, compactar el título+conteo junto a `← Entradas`, y quitar `HoldTimerBanner` donde `BookingStepHeader` ya muestra el reloj.

#### H8.2 — Doble presentación del resumen de función en móvil en Pasos 1 y 2
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepHeader.tsx:194-199`, `apps/web/src/components/booking/BookingStepsPanels.tsx:114, 279-285, 693-759`
- **Impacto (Móvil):** `BookingStepHeader` ya muestra película, formato, sala, fecha y hora; debajo del formulario vuelve a aparecer `ShowtimeSummaryCard` con exactamente esos mismos cinco datos.
- **Fix mínimo:** Ocultar `ShowtimeSummaryCard` en `< lg` en Paso 1 (sin información adicional) y mostrar únicamente el subtotal compacto en Paso 2 y Paso 4 en móvil.

#### H8.3 — Altura y padding superior del Hero pueden empujar controles de carrusel cerca del pliegue inferior
- **Severidad:** `Baja`
- **Archivo y líneas:** `apps/web/src/components/home/EditorialHero.tsx:56, 99`
- **Impacto (Móvil 375×667 y laptops 1280×720):** `min-h-[580px]` + `pt-36` deja los botones y `HeroNavigation` muy abajo respecto al primer pantallazo.
- **Fix mínimo:** Ajustar a `min-h-[520px] sm:min-h-[600px] lg:min-h-[72vh]` y `pt-24 sm:pt-32`.

---

### H9: Ayudar a los usuarios a reconocer, diagnosticar y recuperarse de errores

#### H9.1 — Validación de formularios sin asociación por campo (`aria-invalid`, borde de error, foco)
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepsPanels.tsx:55-102`, `apps/web/src/pages/ShowtimeSeatPage.tsx:277-289`, `apps/web/src/pages/TicketLookupPage.tsx:14-29, 61-99`, `apps/web/src/components/admin/AdminForms.tsx:101-193`
- **Impacto (PC, móvil y accesibilidad):** Los errores se muestran en un único cuadro genérico al final del formulario sin resaltar qué input falló, sin `aria-invalid`/`aria-describedby` y validando un campo por intento (si faltan nombre y correo, el usuario debe enviar dos veces para descubrir ambos errores).
- **Fix mínimo:** Validar todos los campos en un solo paso, mostrar mensajes inline bajo cada input con `aria-invalid="true"` y borde vermilion, y mover el foco al primer campo con error.

#### H9.2 — Doble disparo de `handleTimerExpired` y salto brusco sin scroll al expirar el apartado
- **Severidad:** `Alta`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:416-423, 545, 940, 1098, 1176`, `apps/web/src/components/booking/BookingStepHeader.tsx:52-55`, `apps/web/src/components/theater/HoldTimerBanner.tsx:27-30`
- **Impacto (PC y móvil):** Tener `BookingStepHeader` y `HoldTimerBanner` montados a la vez con `onExpired={handleTimerExpired}` dispara dos recargas simultáneas al llegar a `00:00`. Si el usuario estaba en Paso 4 o 5 con scroll abajo, es devuelto al Paso 3 y puede no ver el banner `notice` arriba.
- **Fix mínimo:** Mantener un único propietario del callback `onExpired` (`BookingStepHeader`) y ejecutar `window.scrollTo({ top: 0, behavior: 'auto' })` dentro de `handleTimerExpired`.

#### H9.3 — Tocar una butaca ocupada o apartada en la sala 3D no produce ninguna respuesta en móvil
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/theater/TheaterScene3D.tsx:1011-1019`, `apps/web/src/pages/ShowtimeSeatPage.tsx:340-342`
- **Impacto (Móvil):** Al no existir cursor `not-allowed` en pantallas táctiles, tocar una butaca roja/gris sin respuesta hace parecer que el toque falló o que la pantalla 3D se trabó.
- **Fix mínimo:** Disparar `onSeatSelect` (o un callback de aviso) también para asientos `sold`/`held` y mostrar un aviso breve de 2 s: `"D5 ocupado"` o `"D5 apartado por otra persona"`.

#### H9.4 — Error al cancelar reserva en `/admin` queda tapado detrás del modal de confirmación
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/AdminPage.tsx:201-220, 431-449, 1077-1117`
- **Impacto (PC y móvil — Admin):** Si falla `adminApi.cancelReservation`, `setFeedback` pinta el error en la página de fondo mientras el diálogo modal (`z-50`) permanece abierto encima bloqueando su lectura.
- **Fix mínimo:** Renderizar un mensaje `cancelError` dentro del propio modal de cancelación (limpiándolo al cerrar/reintentar).

---

### H10: Ayuda y documentación

#### H10.1 — Falta micro-guía inicial de interacción en la Sala 3D
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/pages/ShowtimeSeatPage.tsx:530-900, 944-946`, `apps/web/src/components/theater/TheaterScene3D.tsx:1158-1215`
- **Impacto (PC y móvil):** La instrucción `"Toca cualquier butaca disponible en la sala 3D..."` está escondida dentro del drawer cerrado (`L945`), y en ningún lugar se indica que se puede arrastrar para mover la cámara o usar la vista en primera persona desde la butaca.
- **Fix mínimo:** Mostrar una línea discreta sobre el dock inferior únicamente cuando `mySeats.length === 0`: `"Toca una butaca para apartarla · Arrastra para explorar la sala"` (se oculta automáticamente tras elegir el primer asiento).

#### H10.2 — Falta aclarar condiciones de elegibilidad para tarifa reducida ("Niño / Adulto Mayor -20%")
- **Severidad:** `Media`
- **Archivo y líneas:** `apps/web/src/components/booking/BookingStepsPanels.tsx:206-217`
- **Impacto (PC y móvil):** Genera incertidumbre antes de elegir tarifas sobre el límite de edad para niños y si se solicita cédula/carné al ingresar.
- **Fix mínimo:** Completar la descripción en Paso 2 con una sola frase: `"Menores de 12 años y personas mayores de 65 años (requiere documento en taquilla)."`

#### H10.3 — Micro-ayuda faltante para localizar código `PLC-XXXXXX` y firma `sig` en verificador QR
- **Severidad:** `Baja`
- **Archivo y líneas:** `apps/web/src/pages/TicketLookupPage.tsx:56-75`, `apps/web/src/pages/AdminPage.tsx:890-935`
- **Impacto (PC y móvil):** Quien perdió su código no sabe cómo proceder; en `/admin`, el campo `"Firma criptográfica (sig)"` no indica que se puede autocompletar desde `"Probar QR"` en la lista de reservas o leyendo el texto del QR.
- **Fix mínimo:** Añadir una línea de ayuda contextual bajo ambos formularios.

---

## 4. Priorización Sugerida de Ejecución

| Prioridad | Bloque de cambios | Heurísticas impactadas | Esfuerzo estimado |
|---|---|---|---|
| **P0 (Inmediato)** | Hero CTA + clic en póster `NowShowing` + paridad de color 3D/2D + precios reales (`lineItems`) en Paso 3 | H1, H2, H4, H5 | Bajo (1–2 h) |
| **P0 (Inmediato)** | Feedback táctil/carga en 3D + aviso al tocar butaca ocupada + limpieza de overlays/reloj duplicado + `onExpired` único | H1, H6, H8, H9, H10 | Bajo (2 h) |
| **P1 (Corto plazo)** | Límite de cupo real en Paso 2 + validación inline por campo + auto-prefijo `PLC-` / foco correo / botón copiar código | H5, H6, H7, H9 | Bajo (1–2 h) |
| **P1 (Corto plazo)** | Zoom CSS sin `transform: scale()` en `SeatMap2D` + historial de pasos (`?step=N`) + confirmación en acciones destructivas de `/admin` | H3, H7, H9 | Medio (2–3 h) |
| **P2 (Estructural)** | Reordenar wizard para permitir explorar/elegir asientos antes de solicitar Nombre y Correo + resolver persistencia/visibilidad de Dulcería | H2, H3 | Medio (3–4 h) |
