import crypto from 'node:crypto';

export interface PaymentChargeRequest {
  amountCrc: number;
  currency: 'CRC';
  buyerName: string;
  buyerEmail: string;
  simulateFailure?: boolean;
}

export type PaymentChargeResult =
  | { ok: true; paymentRef: string }
  | { ok: false; reason: string };

export interface PaymentProvider {
  readonly name: string;
  charge(request: PaymentChargeRequest): Promise<PaymentChargeResult>;
}

export class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = 'simulated';

  async charge(request: PaymentChargeRequest): Promise<PaymentChargeResult> {
    if (request.simulateFailure) {
      return {
        ok: false,
        reason: 'Pago rechazado en modo de prueba. Tus campos siguen apartados para que puedas reintentar.',
      };
    }

    const ref = `SIM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    return { ok: true, paymentRef: ref };
  }
}
