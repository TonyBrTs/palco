import { z } from 'zod';
import { MAX_SEATS_PER_ORDER } from './pricing.js';

export const SessionIdSchema = z.string().uuid();

export const AcquireHoldSchema = z.object({
  sessionId: SessionIdSchema,
  seatId: z.number().int().positive(),
});

export const ReservationSeatInputSchema = z.object({
  seatId: z.number().int().positive(),
  ticketType: z.enum(['general', 'reduced']).default('general'),
});

export const CreateReservationSchema = z.object({
  showtimeId: z.number().int().positive(),
  sessionId: SessionIdSchema,
  buyerName: z
    .string()
    .trim()
    .min(2, 'Ingresa tu nombre completo')
    .max(120, 'El nombre es demasiado largo'),
  buyerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido')
    .max(160),
  seats: z
    .array(ReservationSeatInputSchema)
    .min(1, 'Debes seleccionar al menos un campo')
    .max(MAX_SEATS_PER_ORDER, `Máximo ${MAX_SEATS_PER_ORDER} campos por compra`),
  simulateFailure: z.boolean().optional().default(false),
});

export const LookupReservationSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^PLC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/, 'Formato de código inválido (ej. PLC-7K3M9Q)'),
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido'),
});

export type AcquireHoldInput = z.infer<typeof AcquireHoldSchema>;
export type CreateReservationInput = z.infer<typeof CreateReservationSchema>;
export type LookupReservationInput = z.infer<typeof LookupReservationSchema>;
