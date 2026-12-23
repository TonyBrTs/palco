import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Layout } from '../components/Layout.js';
import { SectionLabel } from '../components/ui/index.js';

interface InfoSectionContent {
  category: string;
  title: string;
  lead: string;
  blocks: Array<{ heading: string; body: string }>;
  showInquiryForm?: boolean;
  inquirySubject?: string;
}

const INFO_PAGES: Record<string, InfoSectionContent> = {
  'quienes-somos': {
    category: 'SOBRE PALCO',
    title: 'Quiénes somos',
    lead: 'PALCO es una sala de cine contemporánea en Costa Rica diseñada para que elegir tu función y tu butaca sea parte del ritual de ir al cine.',
    blocks: [
      {
        heading: 'Curaduría y proyección',
        body: 'Combinamos funciones calibradas en 2D, 3D e IMAX con una experiencia digital transparente: puedes explorar la sala en 3D antes de reservar para comprobar la distancia y el ángulo real hacia la pantalla.',
      },
      {
        heading: 'Taquilla directa en colones',
        body: 'Todos los precios se muestran en colones costarricenses (₡) y los horarios corresponden a hora local de Costa Rica (UTC-6). Al completar tu compra recibes tu entrada digital con código QR listo para ingresar.',
      },
    ],
  },
  'formatos-y-salas': {
    category: 'SOBRE PALCO',
    title: 'Formatos y salas',
    lead: 'Contamos con tres salas configuradas para distintos formatos de proyección, todas disponibles con vista previa interactiva en 3D y mapa 2D.',
    blocks: [
      {
        heading: 'Sala 1 · Estándar (2D y 3D)',
        body: 'Sala de formato clásico con gradería progresiva, visibilidad despejada desde todas las filas y sección VIP tapizada en cuero.',
      },
      {
        heading: 'Sala 2 · Gran Formato (IMAX y 3D)',
        body: 'Pantalla ampliada de gran formato con geometría envolvente para proyecciones IMAX y 3D de alta inmersión.',
      },
      {
        heading: 'Sala 3 · Estadio XL (245 butacas)',
        body: 'Nuestra sala de mayor capacidad con distribución tipo estadio de 13 filas, pasillo transversal central y espacios dedicados para silla de ruedas y acompañante.',
      },
    ],
  },
  terminos: {
    category: 'SOBRE PALCO',
    title: 'Términos y condiciones',
    lead: 'Condiciones generales de compra, tarifas preferenciales y uso de boletos digitales en PALCO.',
    blocks: [
      {
        heading: 'Compra y emisión de entradas',
        body: 'Cada orden permite seleccionar hasta 8 entradas por transacción. Una vez confirmada la compra, el sistema genera un código único (PLC-XXXXXX) y un código QR verificable en el acceso a sala.',
      },
      {
        heading: 'Tarifas preferenciales',
        body: 'La tarifa Niño / Adulto Mayor aplica un 20% de descuento sobre el valor de la butaca seleccionada. Las butacas VIP tienen un recargo del 50% sobre la tarifa base.',
      },
      {
        heading: 'Recuperación de boletos',
        body: 'Puedes consultar, descargar o imprimir tus entradas en cualquier momento desde la sección Mis entradas utilizando tu código de reserva y el correo electrónico del comprador.',
      },
    ],
  },
  'eventos-privados': {
    category: 'PUBLICIDAD Y EVENTOS',
    title: 'Eventos privados',
    lead: 'Reserva una sala completa de PALCO para funciones privadas, lanzamientos, celebraciones o presentaciones especiales.',
    blocks: [
      {
        heading: 'Salas a tu medida',
        body: 'Disponemos de salas desde formato íntimo hasta Sala 3 Estadio XL con 245 butacas, soporte audiovisual y coordinación en barra de dulcería.',
      },
    ],
    showInquiryForm: true,
    inquirySubject: 'Solicitud de evento privado',
  },
  'ventas-empresariales': {
    category: 'PUBLICIDAD Y EVENTOS',
    title: 'Ventas empresariales',
    lead: 'Paquetes corporativos de entradas, funciones exclusivas para equipos de trabajo y convenios para empresas en Costa Rica.',
    blocks: [
      {
        heading: 'Beneficios para organizaciones',
        body: 'Coordinamos bloques de entradas por volumen, funciones cerradas para clientes o colaboradores y facturación empresarial.',
      },
    ],
    showInquiryForm: true,
    inquirySubject: 'Consulta de ventas empresariales',
  },
  publicidad: {
    category: 'PUBLICIDAD Y EVENTOS',
    title: 'Publicidad en pantalla',
    lead: 'Presenta tu marca en gran formato antes del inicio de cada función en nuestras salas 2D, 3D e IMAX.',
    blocks: [
      {
        heading: 'Formatos publicitarios',
        body: 'Pauta audiovisual en pantalla previa a los avances, activaciones en lobby y patrocinios de funciones especiales.',
      },
    ],
    showInquiryForm: true,
    inquirySubject: 'Consulta de publicidad en pantalla',
  },
  contacto: {
    category: 'CONTÁCTENOS',
    title: 'Escríbenos',
    lead: '¿Tienes una consulta sobre una función, tus entradas digitales o accesibilidad en sala? Envíanos tu mensaje y te responderemos a la brevedad.',
    blocks: [],
    showInquiryForm: true,
    inquirySubject: 'Consulta general',
  },
  'trabaja-con-nosotros': {
    category: 'CONTÁCTENOS',
    title: 'Trabaja con nosotros',
    lead: 'Buscamos personas apasionadas por el cine y el servicio para nuestras áreas de taquilla, atención en sala, dulcería y operación técnica.',
    blocks: [
      {
        heading: 'Áreas de operación',
        body: 'Taquilla y experiencia de visitantes, barra de alimentos y bebidas, cabina de proyección y gestión operativa.',
      },
    ],
    showInquiryForm: true,
    inquirySubject: 'Postulación laboral',
  },
};

export function InfoPage() {
  const { slug = '' } = useParams();
  const content = INFO_PAGES[slug];

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setFormError(null);
    setSubmitted(false);
  }, [slug]);

  if (!content) {
    return (
      <Layout theme="sala">
        <div className="mx-auto max-w-xl py-12 text-center space-y-4">
          <SectionLabel>PALCO</SectionLabel>
          <h1 className="font-display text-[28px] text-[var(--paper)]">
            Sección no encontrada
          </h1>
          <p className="text-[15px] text-[var(--on-dark-secondary)]">
            La página informativa solicitada no existe. Puedes volver a la cartelera principal.
          </p>
          <div className="pt-2">
            <Link to="/" className="btn-primary uppercase tracking-[0.06em] text-[13px]">
              Volver a cartelera
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Ingresa tu nombre completo.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (message.trim().length < 10) {
      setFormError('Cuéntanos un poco más en tu mensaje (mínimo 10 caracteres).');
      return;
    }
    setSubmitted(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <Layout theme="sala">
      <div className="mx-auto max-w-3xl space-y-8 py-4">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] transition-colors"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a cartelera</span>
          </Link>
        </div>

        <header className="space-y-3 border-b border-[var(--on-dark-border)] pb-6">
          <SectionLabel>{content.category}</SectionLabel>
          <h1 className="font-display text-[32px] sm:text-[42px] leading-[1.05] text-[var(--paper)]">
            {content.title}
          </h1>
          <p className="text-[16px] sm:text-[17px] leading-relaxed text-[var(--on-dark-secondary)]">
            {content.lead}
          </p>
        </header>

        {content.blocks.length > 0 && (
          <div className="divide-y divide-[var(--on-dark-border)] border-b border-[var(--on-dark-border)]">
            {content.blocks.map((block) => (
              <section key={block.heading} className="py-6 space-y-2">
                <h2 className="font-display text-[20px] sm:text-[22px] text-[var(--paper)]">
                  {block.heading}
                </h2>
                <p className="text-[15px] leading-relaxed text-[var(--on-dark-secondary)]">
                  {block.body}
                </p>
              </section>
            ))}
          </div>
        )}

        {content.showInquiryForm && (
          <section className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)]">
                {content.inquirySubject}
              </p>
              <h2 className="font-display text-[22px] text-[var(--paper)]">
                Envíanos un mensaje
              </h2>
            </div>

            {submitted ? (
              <div
                role="status"
                className="palco-pop rounded-[var(--radius-sm)] border border-[#3BE092]/70 bg-[#1F8F5C]/20 p-5 space-y-3"
              >
                <p className="font-semibold text-[var(--paper)]">
                  Mensaje recibido correctamente
                </p>
                <p className="text-[14px] text-[var(--on-dark-secondary)]">
                  Gracias por escribir a PALCO. Nuestro equipo revisará tu solicitud y te contactará por correo.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="btn-secondary text-[12px] uppercase tracking-[0.06em]"
                >
                  Enviar otro mensaje
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="info-name" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
                      Nombre completo
                    </label>
                    <input
                      id="info-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Tu nombre"
                      className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 text-[14px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="info-email" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
                      Correo electrónico
                    </label>
                    <input
                      id="info-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 text-[14px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="info-message" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
                    Mensaje
                  </label>
                  <textarea
                    id="info-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Escribe los detalles de tu consulta..."
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 py-2.5 text-[14px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-2.5 text-[13px] text-[var(--paper)]"
                  >
                    {formError}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn-primary w-full sm:w-auto uppercase tracking-[0.06em] text-[13px]"
                  >
                    Enviar mensaje
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </div>
    </Layout>
  );
}
