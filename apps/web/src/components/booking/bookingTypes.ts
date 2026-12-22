export type BookingStep = 1 | 2 | 3 | 4 | 5;

export interface BookingStepMeta {
  id: BookingStep;
  code: string;
  label: string;
}

export const BOOKING_STEPS: BookingStepMeta[] = [
  { id: 1, code: '01', label: 'USUARIO' },
  { id: 2, code: '02', label: 'ENTRADAS' },
  { id: 3, code: '03', label: 'ASIENTOS' },
  { id: 4, code: '04', label: 'ALIMENTOS Y BEBIDAS' },
  { id: 5, code: '05', label: 'CONFIRMACIÓN Y PAGO' },
];

export interface ConcessionItem {
  id: string;
  category: 'Combos' | 'Snacks' | 'Bebidas';
  name: string;
  description: string;
  priceCrc: number;
}

export const CONCESSION_ITEMS: ConcessionItem[] = [
  {
    id: 'combo-clasico',
    category: 'Combos',
    name: 'Combo PALCO Clásico',
    description: 'Palomitas grandes de mantequilla + 2 refrescos medianos.',
    priceCrc: 6500,
  },
  {
    id: 'combo-duo',
    category: 'Combos',
    name: 'Combo Dúo Editorial',
    description: 'Palomitas grandes (saladas o caramelo) + nachos con queso + 2 bebidas grandes.',
    priceCrc: 9200,
  },
  {
    id: 'palomitas-grandes',
    category: 'Snacks',
    name: 'Palomitas Grandes',
    description: 'Recién hechas: mantequilla clásica o caramelo artesanal.',
    priceCrc: 3600,
  },
  {
    id: 'nachos-cheddar',
    category: 'Snacks',
    name: 'Nachos con Queso Cheddar',
    description: 'Tortillas crujientes con salsa de queso tibio y jalapeños aparte.',
    priceCrc: 3400,
  },
  {
    id: 'refresco-grande',
    category: 'Bebidas',
    name: 'Refresco Grande 750 ml',
    description: 'Coca-Cola, Coca-Cola Zero, Sprite o té frío limón.',
    priceCrc: 2200,
  },
  {
    id: 'agua-mineral',
    category: 'Bebidas',
    name: 'Agua Purificada 600 ml',
    description: 'Fría, con o sin gas.',
    priceCrc: 1500,
  },
];

export interface BookingDraft {
  step: BookingStep;
  buyerName: string;
  buyerEmail: string;
  generalCount: number;
  reducedCount: number;
  concessions: Record<string, number>;
}

export function createEmptyBookingDraft(): BookingDraft {
  return {
    step: 1,
    buyerName: '',
    buyerEmail: '',
    generalCount: 1,
    reducedCount: 0,
    concessions: {},
  };
}
