import {
  MAX_SEATS_PER_ORDER,
  TICKET_TYPE_LABELS,
  calculateSeatPriceCrc,
  formatCRC,
  type SeatWithStatus,
  type ShowtimeSeatsResponse,
  type TicketType,
} from '@palco/shared';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../../lib/session.js';
import { Dropdown, SectionLabel } from '../ui/index.js';
import { CONCESSION_ITEMS, type BookingStep } from './bookingTypes.js';

interface UserStepPanelProps {
  data: ShowtimeSeatsResponse;
  buyerName: string;
  buyerEmail: string;
  error: string | null;
  onChangeName: (value: string) => void;
  onChangeEmail: (value: string) => void;
  onNext: () => void;
}

export function UserStepPanel({
  data,
  buyerName,
  buyerEmail,
  error,
  onChangeName,
  onChangeEmail,
  onNext,
}: UserStepPanelProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <div className="palco-step-enter grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-8 space-y-6"
      >
        <div className="space-y-1.5 border-b border-[var(--on-dark-border)] pb-4">
          <SectionLabel index="01">USUARIO</SectionLabel>
          <h2 className="font-display text-[24px] sm:text-[28px] leading-tight text-[var(--paper)]">
            Tus datos de comprador
          </h2>
          <p className="text-[14px] text-[var(--on-dark-secondary)]">
            Usaremos tu nombre y correo para emitir tu boleto digital con código QR y permitirte recuperarlo en Mis entradas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="wizard-buyer-name"
              className="block text-[13px] font-medium text-[var(--paper)] mb-2"
            >
              Nombre completo
            </label>
            <input
              id="wizard-buyer-name"
              type="text"
              required
              autoComplete="name"
              placeholder="Tu nombre completo"
              value={buyerName}
              onChange={(e) => onChangeName(e.target.value)}
              className="w-full min-h-[46px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 text-[15px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
            />
          </div>

          <div>
            <label
              htmlFor="wizard-buyer-email"
              className="block text-[13px] font-medium text-[var(--paper)] mb-2"
            >
              Correo electrónico
            </label>
            <input
              id="wizard-buyer-email"
              type="email"
              required
              autoComplete="email"
              placeholder="tu@correo.com"
              value={buyerEmail}
              onChange={(e) => onChangeEmail(e.target.value)}
              className="w-full min-h-[46px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 text-[15px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-4 py-3 text-[14px] text-[var(--paper)]"
          >
            {error}
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-end">
          <button
            type="submit"
            className="btn-primary w-full sm:w-auto uppercase tracking-[0.06em] text-[13px]"
          >
            Continuar a Entradas
          </button>
        </div>
      </form>

      <ShowtimeSummaryCard data={data} />
    </div>
  );
}

interface TicketsStepPanelProps {
  data: ShowtimeSeatsResponse;
  generalCount: number;
  reducedCount: number;
  error: string | null;
  onChangeCounts: (general: number, reduced: number) => void;
  onBack: () => void;
  onNext: () => void;
}

export function TicketsStepPanel({
  data,
  generalCount,
  reducedCount,
  error,
  onChangeCounts,
  onBack,
  onNext,
}: TicketsStepPanelProps) {
  const totalSelected = generalCount + reducedCount;
  const availableSeatsCount = data.seats.filter(
    (s) => s.status === 'available' || s.status === 'mine'
  ).length;
  const maxOrderSeats = Math.min(MAX_SEATS_PER_ORDER, availableSeatsCount);
  const generalUnit = calculateSeatPriceCrc(data.showtime.basePriceCrc, 1, 'general');
  const reducedUnit = calculateSeatPriceCrc(data.showtime.basePriceCrc, 1, 'reduced');
  const estimatedSubtotal = generalCount * generalUnit + reducedCount * reducedUnit;
  const hasVip = data.seats.some((s) => s.seatType === 'vip');

  const updateGeneral = (delta: number) => {
    const next = Math.max(0, Math.min(maxOrderSeats - reducedCount, generalCount + delta));
    onChangeCounts(next, reducedCount);
  };

  const updateReduced = (delta: number) => {
    const next = Math.max(0, Math.min(maxOrderSeats - generalCount, reducedCount + delta));
    onChangeCounts(generalCount, next);
  };

  return (
    <div className="palco-step-enter grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
      <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-8 space-y-6">
        <div className="space-y-1.5 border-b border-[var(--on-dark-border)] pb-4">
          <SectionLabel index="02">ENTRADAS</SectionLabel>
          <h2 className="font-display text-[24px] sm:text-[28px] leading-tight text-[var(--paper)]">
            Elige tus entradas
          </h2>
          <p className="text-[14px] text-[var(--on-dark-secondary)]">
            {availableSeatsCount === 0
              ? 'Esta función ya no tiene butacas disponibles.'
              : `Selecciona cuántas entradas necesitas (máximo ${maxOrderSeats} ${
                  availableSeatsCount < MAX_SEATS_PER_ORDER ? 'disponibles en esta función' : 'por compra'
                }). Luego escogerás tus asientos en la sala 3D o 2D.`}
          </p>
        </div>

        <div className="divide-y divide-[var(--on-dark-border)]">
          <div className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-[16px] sm:text-[17px] font-bold text-[var(--paper)]">
                {TICKET_TYPE_LABELS.general}
              </h3>
              <p className="text-[12px] sm:text-[13px] text-[var(--on-dark-secondary)]">
                Tarifa estándar · Formato {data.showtime.format}
              </p>
              <p className="mt-1 font-mono-tabular text-[15px] font-semibold text-[var(--paper)]">
                {formatCRC(generalUnit)}
              </p>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                aria-label="Quitar entrada General"
                disabled={generalCount <= 0}
                onClick={() => updateGeneral(-1)}
                className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)] text-lg font-mono-tabular hover:border-[var(--paper)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                −
              </button>
              <span className="font-mono-tabular text-[18px] font-semibold text-[var(--paper)] w-7 text-center">
                {generalCount}
              </span>
              <button
                type="button"
                aria-label="Agregar entrada General"
                disabled={totalSelected >= maxOrderSeats}
                onClick={() => updateGeneral(1)}
                className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)] text-lg font-mono-tabular hover:border-[var(--vermilion)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                +
              </button>
            </div>
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-[16px] sm:text-[17px] font-bold text-[var(--paper)]">
                {TICKET_TYPE_LABELS.reduced}
              </h3>
              <p className="text-[12px] sm:text-[13px] text-[var(--on-dark-secondary)]">
                Tarifa preferencial con 20% de descuento
              </p>
              <p className="mt-1 font-mono-tabular text-[15px] font-semibold text-[var(--paper)]">
                {formatCRC(reducedUnit)}
              </p>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                aria-label="Quitar entrada Niño o Adulto Mayor"
                disabled={reducedCount <= 0}
                onClick={() => updateReduced(-1)}
                className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)] text-lg font-mono-tabular hover:border-[var(--paper)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                −
              </button>
              <span className="font-mono-tabular text-[18px] font-semibold text-[var(--paper)] w-7 text-center">
                {reducedCount}
              </span>
              <button
                type="button"
                aria-label="Agregar entrada Niño o Adulto Mayor"
                disabled={totalSelected >= maxOrderSeats}
                onClick={() => updateReduced(1)}
                className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)] text-lg font-mono-tabular hover:border-[var(--vermilion)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {hasVip && (
          <p className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] px-4 py-3 text-[13px] text-[var(--on-dark-secondary)]">
            Esta sala cuenta con filas <span className="text-[#E3C382] font-semibold">VIP en cuero</span> (+50% sobre la tarifa base). El precio final se ajustará automáticamente si escoges butacas VIP en el siguiente paso.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-4 py-3 text-[14px] text-[var(--paper)]"
          >
            {error}
          </div>
        )}

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-secondary w-full sm:w-auto text-[13px] uppercase tracking-[0.06em]"
          >
            ← Usuario
          </button>
          <button
            type="button"
            disabled={totalSelected === 0}
            onClick={onNext}
            className="btn-primary w-full sm:w-auto text-[13px] uppercase tracking-[0.06em]"
          >
            Elegir {totalSelected} {totalSelected === 1 ? 'asiento' : 'asientos'}
          </button>
        </div>
      </div>

      <ShowtimeSummaryCard
        data={data}
        extraLines={[
          { label: 'Entradas seleccionadas', value: String(totalSelected) },
          { label: 'Subtotal estimado', value: formatCRC(estimatedSubtotal), bold: true },
        ]}
      />
    </div>
  );
}

interface ConcessionsStepPanelProps {
  data: ShowtimeSeatsResponse;
  mySeats: SeatWithStatus[];
  ticketsSubtotalCrc: number;
  concessions: Record<string, number>;
  onChangeQuantity: (itemId: string, qty: number) => void;
  onBack: () => void;
  onSkip: () => void;
  onNext: () => void;
}

export function ConcessionsStepPanel({
  data,
  mySeats,
  ticketsSubtotalCrc,
  concessions,
  onChangeQuantity,
  onBack,
  onSkip,
  onNext,
}: ConcessionsStepPanelProps) {
  const concessionsSubtotalCrc = CONCESSION_ITEMS.reduce(
    (sum, item) => sum + (concessions[item.id] ?? 0) * item.priceCrc,
    0
  );
  const concessionsCount = Object.values(concessions).reduce((sum, q) => sum + q, 0);

  return (
    <div className="palco-step-enter grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
      <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--on-dark-border)] pb-4">
          <div className="space-y-1.5">
            <SectionLabel index="04">ALIMENTOS Y BEBIDAS</SectionLabel>
            <h2 className="font-display text-[24px] sm:text-[28px] leading-tight text-[var(--paper)]">
              Dulcería PALCO
            </h2>
            <p className="text-[14px] text-[var(--on-dark-secondary)]">
              Agrega combos, palomitas o bebidas para retirar sin fila en barra, o continúa directo al pago.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] underline self-start sm:self-auto min-h-[44px] cursor-pointer"
          >
            Omitir alimentos
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CONCESSION_ITEMS.map((item) => {
            const qty = concessions[item.id] ?? 0;
            return (
              <article
                key={item.id}
                className={`palco-lift rounded-[var(--radius-sm)] border p-4 flex flex-col justify-between gap-4 transition-colors ${
                  qty > 0
                    ? 'border-[var(--vermilion)] bg-[var(--carbon)]'
                    : 'border-[var(--on-dark-border)] bg-[var(--carbon)]/75'
                }`}
              >
                <div className="space-y-1.5">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)]">
                    {item.category}
                  </p>
                  <h3 className="text-[16px] font-bold text-[var(--paper)]">{item.name}</h3>
                  <p className="text-[13px] text-[var(--on-dark-secondary)] leading-snug">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--on-dark-border)]">
                  <span className="font-mono-tabular text-[16px] font-semibold text-[var(--paper)]">
                    {formatCRC(item.priceCrc)}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Quitar ${item.name}`}
                      disabled={qty <= 0}
                      onClick={() => onChangeQuantity(item.id, Math.max(0, qty - 1))}
                      className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] font-mono-tabular hover:border-[var(--paper)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      −
                    </button>
                    <span className="font-mono-tabular text-[15px] font-semibold text-[var(--paper)] w-6 text-center">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Agregar ${item.name}`}
                      disabled={qty >= 8}
                      onClick={() => onChangeQuantity(item.id, Math.min(8, qty + 1))}
                      className="h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] font-mono-tabular hover:border-[var(--vermilion)] active:scale-95 transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      +
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-secondary w-full sm:w-auto text-[13px] uppercase tracking-[0.06em]"
          >
            ← Volver a Asientos
          </button>
          <button
            type="button"
            onClick={onNext}
            className="btn-primary w-full sm:w-auto text-[13px] uppercase tracking-[0.06em]"
          >
            {concessionsCount > 0
              ? `Continuar al pago (${concessionsCount} ${concessionsCount === 1 ? 'producto' : 'productos'})`
              : 'Continuar a Confirmación y Pago'}
          </button>
        </div>
      </div>

      <ShowtimeSummaryCard
        data={data}
        extraLines={[
          { label: 'Asientos apartados', value: mySeats.map((s) => s.code).join(', ') || 'Ninguno' },
          { label: 'Entradas', value: formatCRC(ticketsSubtotalCrc) },
          { label: 'Alimentos y bebidas', value: formatCRC(concessionsSubtotalCrc) },
          {
            label: 'Total estimado',
            value: formatCRC(ticketsSubtotalCrc + concessionsSubtotalCrc),
            bold: true,
          },
        ]}
      />
    </div>
  );
}

interface ConfirmationStepPanelProps {
  data: ShowtimeSeatsResponse;
  buyerName: string;
  buyerEmail: string;
  lineItems: Array<{ seat: SeatWithStatus; ticketType: TicketType; unitPriceCrc: number }>;
  concessions: Record<string, number>;
  simulateFailure: boolean;
  submitting: boolean;
  submitError: string | null;
  onChangeTicketType: (seatId: number, ticketType: TicketType) => void;
  onToggleSimulateFailure: (checked: boolean) => void;
  onEditStep: (step: BookingStep) => void;
  onConfirm: () => void;
}

export function ConfirmationStepPanel({
  data,
  buyerName,
  buyerEmail,
  lineItems,
  concessions,
  simulateFailure,
  submitting,
  submitError,
  onChangeTicketType,
  onToggleSimulateFailure,
  onEditStep,
  onConfirm,
}: ConfirmationStepPanelProps) {
  const ticketsTotalCrc = lineItems.reduce((sum, item) => sum + item.unitPriceCrc, 0);
  const selectedSnacks = CONCESSION_ITEMS.filter((item) => (concessions[item.id] ?? 0) > 0).map(
    (item) => ({ item, qty: concessions[item.id] ?? 0 })
  );
  const snacksTotalCrc = selectedSnacks.reduce(
    (sum, entry) => sum + entry.item.priceCrc * entry.qty,
    0
  );

  return (
    <div className="palco-step-enter grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 items-start">
      <div className="space-y-6">
        <section className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--on-dark-border)] pb-3">
            <div>
              <SectionLabel index="01">USUARIO</SectionLabel>
              <h2 className="font-display text-[20px] text-[var(--paper)] mt-1">
                Datos del comprador
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onEditStep(1)}
              className="font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] underline cursor-pointer min-h-[44px] px-2"
            >
              Editar
            </button>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[14px]">
            <div>
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.1em] text-[var(--on-dark-muted)]">
                Nombre
              </dt>
              <dd className="mt-1 text-[var(--paper)] font-medium">{buyerName}</dd>
            </div>
            <div>
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.1em] text-[var(--on-dark-muted)]">
                Correo
              </dt>
              <dd className="mt-1 text-[var(--paper)] font-medium">{buyerEmail}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--on-dark-border)] pb-3">
            <div>
              <SectionLabel index="03">ASIENTOS Y TARIFAS</SectionLabel>
              <h2 className="font-display text-[20px] text-[var(--paper)] mt-1">
                Campos confirmados ({lineItems.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onEditStep(3)}
              className="font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] underline cursor-pointer min-h-[44px] px-2"
            >
              Cambiar asientos
            </button>
          </div>

          <ul className="divide-y divide-[var(--on-dark-border)]">
            {lineItems.map(({ seat, ticketType, unitPriceCrc }) => (
              <li
                key={seat.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                  <span className="font-mono-tabular text-[16px] font-semibold text-[var(--paper)]">
                    {seat.code}
                  </span>
                  <span className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] px-2 py-0.5 font-mono-tabular text-[11px] text-[var(--on-dark-secondary)]">
                    {seat.seatType === 'vip'
                      ? 'VIP'
                      : seat.seatType === 'accessible'
                        ? 'Silla de Ruedas'
                        : 'Estándar'}
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <Dropdown
                    id={`confirm-ticket-${seat.id}`}
                    ariaLabel={`Tarifa para ${seat.code}`}
                    size="sm"
                    tone="dark"
                    align="right"
                    className="min-w-[190px] sm:min-w-[210px]"
                    value={ticketType}
                    onChange={(val) => onChangeTicketType(seat.id, val as TicketType)}
                    options={[
                      { value: 'general', label: TICKET_TYPE_LABELS.general },
                      { value: 'reduced', label: TICKET_TYPE_LABELS.reduced, meta: '-20%' },
                    ]}
                  />
                  <span className="font-mono-tabular text-[15px] font-semibold text-[var(--paper)] min-w-[84px] text-right">
                    {formatCRC(unitPriceCrc)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {selectedSnacks.length > 0 && (
          <section className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--on-dark-border)] pb-3">
              <div>
                <SectionLabel index="04">ALIMENTOS Y BEBIDAS</SectionLabel>
                <h2 className="font-display text-[20px] text-[var(--paper)] mt-1">
                  Orden de dulcería
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onEditStep(4)}
                className="font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] underline cursor-pointer min-h-[44px] px-2"
              >
                Editar
              </button>
            </div>
            <ul className="divide-y divide-[var(--on-dark-border)] text-[14px]">
              {selectedSnacks.map(({ item, qty }) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[var(--paper)]">
                    <span className="font-mono-tabular text-[var(--vermilion-on-dark)] font-semibold mr-2">
                      {qty}×
                    </span>
                    {item.name}
                  </span>
                  <span className="font-mono-tabular text-[var(--paper)]">
                    {formatCRC(item.priceCrc * qty)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-[12px] text-[var(--on-dark-muted)]">
              El pedido de dulcería se liquida y retira en barra presentando tu código QR de reserva.
            </p>
          </section>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1 border-b border-[var(--on-dark-border)] pb-4">
          <SectionLabel index="05">CONFIRMACIÓN Y PAGO</SectionLabel>
          <h2 className="font-display text-[22px] text-[var(--paper)]">Resumen de pago</h2>
        </div>

        <dl className="space-y-2.5 text-[14px]">
          <div className="flex items-center justify-between">
            <dt className="text-[var(--on-dark-secondary)]">
              Entradas ({lineItems.length})
            </dt>
            <dd className="font-mono-tabular font-semibold text-[var(--paper)]">
              {formatCRC(ticketsTotalCrc)}
            </dd>
          </div>
          {snacksTotalCrc > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-[var(--on-dark-secondary)]">Dulcería (pago en barra)</dt>
              <dd className="font-mono-tabular text-[var(--on-dark-secondary)]">
                {formatCRC(snacksTotalCrc)}
              </dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-[var(--on-dark-border)] pt-3">
            <dt className="font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-muted)]">
              Total a pagar ahora
            </dt>
            <dd className="font-mono-tabular text-[26px] font-semibold text-[var(--paper)]">
              {formatCRC(ticketsTotalCrc)}
            </dd>
          </div>
        </dl>

        <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[var(--paper)]">
              Pago simulado de prueba
            </span>
            <span className="font-mono-tabular text-[11px] uppercase text-[var(--vermilion-on-dark)]">
              CRC (₡)
            </span>
          </div>
          <p className="text-[12px] text-[var(--on-dark-secondary)] leading-relaxed">
            No se realiza cobro real. Al confirmar se guarda tu reserva definitiva y se emite tu entrada digital con QR firmado.
          </p>
          <label className="flex items-center gap-2.5 text-[12px] text-[var(--paper)] cursor-pointer select-none min-h-[44px]">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => onToggleSimulateFailure(e.target.checked)}
              className="h-4 w-4 accent-[var(--vermilion)]"
            />
            <span>Simular tarjeta rechazada</span>
          </label>
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-3 text-[13px] text-[var(--paper)]"
          >
            {submitError}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={submitting || lineItems.length === 0}
            onClick={onConfirm}
            className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
          >
            {submitting
              ? 'Confirmando pago...'
              : `Confirmar y pagar · ${formatCRC(ticketsTotalCrc)}`}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onEditStep(4)}
            className="btn-secondary w-full uppercase tracking-[0.05em] text-[12px]"
          >
            ← Volver a Alimentos
          </button>
        </div>
      </aside>
    </div>
  );
}

function ShowtimeSummaryCard({
  data,
  extraLines = [],
}: {
  data: ShowtimeSeatsResponse;
  extraLines?: Array<{ label: string; value: string; bold?: boolean }>;
}) {
  return (
    <aside className="lg:sticky lg:top-24 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] p-5 sm:p-6 space-y-4">
      <div className="border-b border-[var(--on-dark-border)] pb-3.5">
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)]">
          Función seleccionada
        </p>
        <h3 className="font-display text-[22px] leading-tight text-[var(--paper)] mt-1">
          {data.movie.title}
        </h3>
      </div>

      <dl className="space-y-2.5 text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--on-dark-muted)]">Sala</dt>
          <dd className="text-[var(--paper)] font-medium text-right">{data.hall.name}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--on-dark-muted)]">Formato</dt>
          <dd className="font-mono-tabular text-[var(--paper)]">{data.showtime.format}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--on-dark-muted)]">Fecha</dt>
          <dd className="text-[var(--paper)] capitalize text-right">
            {formatCostaRicaDateLong(data.showtime.startsAt)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--on-dark-muted)]">Hora (CR)</dt>
          <dd className="font-mono-tabular text-[var(--paper)] font-semibold">
            {formatCostaRicaTime(data.showtime.startsAt)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--on-dark-muted)]">Tarifa base</dt>
          <dd className="font-mono-tabular text-[var(--paper)]">
            {formatCRC(data.showtime.basePriceCrc)}
          </dd>
        </div>
      </dl>

      {extraLines.length > 0 && (
        <dl className="border-t border-[var(--on-dark-border)] pt-3.5 space-y-2 text-[13px]">
          {extraLines.map((line) => (
            <div key={line.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--on-dark-muted)]">{line.label}</dt>
              <dd
                className={`font-mono-tabular text-right ${
                  line.bold
                    ? 'text-[18px] font-semibold text-[var(--paper)]'
                    : 'text-[var(--paper)] font-medium'
                }`}
              >
                {line.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}
