import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { CanelitoSticker } from "@/components/puestito/canelito-sticker";
import ContactForm from "./ContactForm";

export const metadata: Metadata = {
  title: "Ayuda y contacto · Puestito",
  description: "Respuestas rápidas para comprar y vender en Puestito, y un formulario para escribirnos.",
};

const FAQ: { group: string; items: { q: string; a: React.ReactNode }[] }[] = [
  {
    group: "Si compras",
    items: [
      {
        q: "¿Cómo hago un pedido?",
        a: (
          <>
            Entra a <Link href="/mercados" className="font-semibold text-[#B75D29] underline underline-offset-2">Mercados</Link>, elige un puesto,
            agrega productos y confirma. El puesto recibe tu pedido y te avisa cuando esté listo para recoger.
          </>
        ),
      },
      {
        q: "¿Cómo pago?",
        a: "Puedes pagar al recoger en el puesto, o pagar desde tu celular con CoDi. Con CoDi el pedido aparece pagado en cuanto el banco confirma el cobro.",
      },
      {
        q: "¿Dónde veo mis pedidos?",
        a: (
          <>
            En <Link href="/cuenta?tab=pedidos" className="font-semibold text-[#B75D29] underline underline-offset-2">Mi cuenta → Pedidos</Link> ves
            cada pedido con su estado: recibido, confirmado, listo o entregado.
          </>
        ),
      },
      {
        q: "¿Cómo encuentro el puesto dentro del mercado?",
        a: "En la página de cada mercado hay un mapa con la ubicación de los puestos. Toca el puesto para ver su número y cómo llegar.",
      },
    ],
  },
  {
    group: "Si vendes",
    items: [
      {
        q: "¿Cómo registro mi puesto?",
        a: (
          <>
            Desde <Link href="/puesto/registro" className="font-semibold text-[#B75D29] underline underline-offset-2">Vender en Puestito</Link>:
            eliges tu mercado, tu número de puesto y marcas dónde está. Toma unos minutos y puedes dejarlo a medias y seguir después.
          </>
        ),
      },
      {
        q: "¿Cómo cobro con CoDi?",
        a: "En tu panel, toca «Cobrar», escribe el monto y muestra el código al cliente. Cuando el banco confirma el pago, tu panel suena y lo marca como pagado.",
      },
      {
        q: "No me aparece un pago que el cliente dice que hizo",
        a: "Un pago se marca como cobrado solo cuando el banco lo confirma. Espera un par de minutos; si no aparece, pide al cliente su comprobante y escríbenos con la hora y el monto.",
      },
      {
        q: "¿Funciona sin internet?",
        a: "Puedes registrar ventas en efectivo sin señal: se guardan en tu celular y se envían solas cuando vuelve la conexión. Los cobros con CoDi sí necesitan internet.",
      },
    ],
  },
];

export default function AyudaPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <header className="flex items-center gap-4">
        <CanelitoSticker name="soporte" size={88} motion="float" />
        <div>
          <h1 className="text-3xl font-extrabold text-[#302D24]">¿En qué te ayudamos?</h1>
          <p className="mt-1 text-base text-[#3D392F]">Respuestas rápidas para comprar y vender. Si no está aquí, escríbenos abajo.</p>
        </div>
      </header>

      {FAQ.map((section) => (
        <section key={section.group} className="mt-10">
          <h2 className="mb-3 text-lg font-bold text-[#302D24]">{section.group}</h2>
          <div className="divide-y divide-[#EFE3C9] overflow-hidden rounded-2xl border border-[#E4D8C3] bg-white">
            {section.items.map((item) => (
              <details key={item.q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-base font-semibold text-[#302D24] hover:bg-[#FBF6EC] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown size={18} aria-hidden className="shrink-0 text-[#6B6457] transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-5 pb-4 text-base leading-relaxed text-[#3D392F]">{item.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section id="contacto" className="mt-12 scroll-mt-24">
        <h2 className="text-lg font-bold text-[#302D24]">Escríbenos</h2>
        <p className="mt-1 text-base text-[#3D392F]">Te respondemos al correo que nos dejes.</p>
        <ContactForm />
      </section>
    </div>
  );
}
