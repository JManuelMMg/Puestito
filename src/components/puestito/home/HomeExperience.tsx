"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Search, ShoppingBasket, Store, MessageCircle, MapPin } from "lucide-react";
import { unitLabel } from "@/lib/units";

export type Soy = "comprador" | "vendedor";

export interface HomeTag {
  id: string;
  name: string;
  price: number;
  unit: string;
  promo: boolean;
}

export interface HomeCategory {
  id: string;
  name: string;
  count: number;
}

interface Props {
  initial: Soy | null;
  tags: HomeTag[];
  categories: HomeCategory[];
  marketCount: number;
}

const QUESTION = "¡Hola! Soy Canelito. ¿Vienes a comprar o tienes un puesto?";
const ANSWER: Record<Soy, string> = {
  comprador: "¡Órale! Busca lo que se te antoje o pídemelo a mí: yo lo agrego a tu carrito.",
  vendedor: "¡Qué gusto! Con Puestito cobras, pesas y llevas tu inventario desde el celular.",
};

const EASE = [0.16, 1, 0.3, 1] as const;

function money(n: number) {
  return `$${n.toLocaleString("es-MX", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Escribe el texto letra por letra (o de golpe si se pidió menos movimiento). */
function useTyped(text: string, run: boolean, still: boolean) {
  // Arranca completo (así se ve aunque no haya cargado JavaScript).
  const [typed, setTyped] = useState<{ text: string; n: number }>({ text, n: text.length });
  useEffect(() => {
    if (!run || still) return;
    let i = 0;
    const id = setInterval(() => {
      setTyped({ text, n: i });
      i += 1;
      if (i > text.length) clearInterval(id);
    }, 26);
    return () => clearInterval(id);
  }, [text, run, still]);
  if (still || !run) return text;
  return typed.text === text ? text.slice(0, typed.n) : "";
}

function ask(message: string) {
  window.dispatchEvent(new CustomEvent("puestito:ask-canelito", { detail: { message } }));
}

// Posiciones de las etiquetas colgantes (en % del hero) y su vaivén.
const SLOTS = [
  // Sobre Canelito (columna izquierda, por encima de su cabeza)
  { left: "6%", top: 0, len: 26, r0: -5, r1: 4, dur: 4.6, delay: 0 },
  { left: "15%", top: 0, len: 92, r0: 3, r1: -4, dur: 5.2, delay: -1.4 },
  { left: "26%", top: 0, len: 40, r0: -3, r1: 5, dur: 4.1, delay: -2.6 },
  // Orilla derecha, junto a la conversación
  { left: "86%", top: 0, len: 150, r0: 4, r1: -3, dur: 5.8, delay: -0.8 },
  { left: "94%", top: 0, len: 48, r0: -4, r1: 3, dur: 5, delay: -3.1 },
];

export default function HomeExperience({ initial, tags, categories, marketCount }: Props) {
  const still = !!useReducedMotion();
  const [soy, setSoy] = useState<Soy | null>(initial);
  const [asked, setAsked] = useState(false);
  const pathRef = useRef<HTMLDivElement>(null);

  // La pregunta se escribe cuando Canelito ya se asomó.
  useEffect(() => {
    const t = setTimeout(() => setAsked(true), still ? 0 : 300);
    return () => clearTimeout(t);
  }, [still]);

  const question = useTyped(QUESTION, asked, still);
  const reply = useTyped(soy ? ANSWER[soy] : "", !!soy, still);

  function choose(next: Soy) {
    setSoy(next);
    const url = new URL(window.location.href);
    url.searchParams.set("soy", next);
    window.history.replaceState(null, "", url);
    // Sube lo justo para ver la respuesta de Canelito y el inicio del camino.
    setTimeout(() => {
      const el = pathRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.42;
      if (top > window.scrollY) window.scrollTo({ top, behavior: still ? "auto" : "smooth" });
    }, still ? 0 : 420);
  }

  return (
    <div>
      {/* ─── Primer viewport: el puesto ─────────────────────────── */}
      <section className="relative isolate overflow-hidden bg-[#F3E9D7]" aria-labelledby="home-title">
        {/* Toldo */}
        <div aria-hidden className="relative z-20">
          <div className="toldo h-7 sm:h-9" />
          <div className="toldo-orilla" />
        </div>
        <div aria-hidden className="toldo-sombra pointer-events-none absolute inset-0 -z-10" />

        {/* Etiquetas de precio reales colgando del toldo */}
        <div aria-hidden={tags.length === 0} className="pointer-events-none absolute inset-x-0 top-9 z-0 hidden h-[420px] lg:block">
          {tags.slice(0, SLOTS.length).map((t, i) => {
            const s = SLOTS[i];
            return (
              <Link
                key={t.id}
                href={`/producto/${t.id}`}
                tabIndex={-1}
                className="etiqueta pointer-events-auto absolute -ml-[62px] block"
                style={{
                  left: s.left,
                  top: s.top,
                  ["--r0" as string]: `${s.r0}deg`,
                  ["--r1" as string]: `${s.r1}deg`,
                  ["--dur" as string]: `${s.dur}s`,
                  ["--delay" as string]: `${s.delay}s`,
                  transformOrigin: `50% 0`,
                }}
              >
                <span className="mx-auto block w-px bg-[#6E675A]/50" style={{ height: s.len }} />
                <span
                  className={`relative -mt-1 block w-[124px] rounded-[10px] px-3 pb-3 pt-5 text-[#302D24] shadow-[0_10px_18px_-8px_rgb(48_45_36/0.45)] ${
                    t.promo ? "bg-[#D99D48]" : "bg-[#FBF6EC]"
                  }`}
                >
                  <span className="absolute left-1/2 top-1.5 h-2 w-2 -translate-x-1/2 rounded-full bg-[#F3E9D7] ring-1 ring-[#302D24]/20" />
                  <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-[#302D24]/75">
                    {t.name}
                  </span>
                  <span className="font-display mt-0.5 block text-[26px] font-extrabold leading-none tracking-tight">
                    {money(t.price)}
                  </span>
                  <span className="block text-[11px] text-[#302D24]/70">por {unitLabel(t.unit).toLowerCase()}</span>
                </span>
              </Link>
            );
          })}
        </div>

        <div className="relative z-10 mx-auto grid max-w-6xl items-end gap-x-10 px-4 pt-8 sm:pt-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:pt-16">
          {/* Texto y conversación */}
          <div className="order-1 pb-6 md:order-2 md:pb-24">
            <h1
              id="home-title"
              className="entra font-display max-w-[15ch] text-balance text-[clamp(2.5rem,6.2vw,4.75rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-[#302D24]"
            >
              Tu mercado, a un toque.
            </h1>

            {/* Burbuja de Canelito */}
            <div className="mt-7 max-w-lg" aria-live="polite">
              <p
                style={{ ["--d" as string]: "0.35s" }}
                className="entra relative origin-bottom-left rounded-[22px] rounded-bl-md bg-white px-5 py-4 text-[17px] leading-snug text-[#302D24] shadow-[0_14px_30px_-18px_rgb(48_45_36/0.55)]"
              >
                <span className="sr-only">{QUESTION}</span>
                <span aria-hidden>
                  {question}
                  {question.length < QUESTION.length && <span className="ml-0.5 inline-block w-2 animate-pulse">▍</span>}
                </span>
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="¿Vienes a comprar o tienes un puesto?">
                {(
                  [
                    { v: "comprador", label: "Vengo a comprar", icon: ShoppingBasket },
                    { v: "vendedor", label: "Tengo un puesto", icon: Store },
                  ] as const
                ).map(({ v, label, icon: Icon }, i) => {
                  const active = soy === v;
                  return (
                    <motion.button
                      key={v}
                      type="button"
                      onClick={() => choose(v)}
                      aria-pressed={active}
                      style={{ ["--d" as string]: `${0.6 + i * 0.08}s` }}
                      whileTap={still ? undefined : { scale: 0.97 }}
                      className={`entra group flex min-h-[64px] items-center gap-3 rounded-2xl px-4 text-left text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B75D29]/35 sm:text-base ${
                        active
                          ? "bg-[#B75D29] text-white shadow-[0_12px_24px_-12px_rgb(183_93_41/0.8)]"
                          : v === "comprador"
                            ? "bg-[#302D24] text-[#F7F0E4] hover:bg-[#B75D29]"
                            : "border-2 border-[#302D24] text-[#302D24] hover:bg-[#302D24] hover:text-[#F7F0E4]"
                      }`}
                    >
                      <Icon size={22} className="shrink-0" aria-hidden />
                      {label}
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {soy && (
                  <motion.p
                    key={soy}
                    initial={still ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={still ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.35, ease: EASE }}
                    className="mt-4 rounded-[22px] rounded-tl-md bg-[#302D24] px-5 py-3.5 text-[15px] leading-snug text-[#F7F0E4]"
                  >
                    {reply}
                  </motion.p>
                )}
              </AnimatePresence>

              {/* Atajo directo: buscar sin conversar */}
              <form action="/mercados/buscar" method="get" className="mt-5">
                <label className="relative block">
                  <span className="sr-only">Buscar productos en los puestos</span>
                  <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6E675A]" aria-hidden />
                  <input
                    type="search"
                    name="q"
                    placeholder="Jitomate, queso, flores…"
                    className="w-full rounded-full border border-[#302D24]/15 bg-[#FBF6EC] py-3 pl-11 pr-28 text-[15px] text-[#302D24] caret-[#B75D29] placeholder:text-[#6E675A]/80 focus:border-[#B75D29] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#B75D29]/20"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[#B75D29] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9A4A20]"
                  >
                    Buscar
                  </button>
                </label>
                <p className="mt-2 pl-4 text-sm text-[#6E675A]">
                  o{" "}
                  <Link href="/mercados" className="font-semibold text-[#302D24] underline decoration-[#B75D29]/50 underline-offset-4 hover:text-[#B75D29]">
                    recorre {marketCount > 0 ? `los ${marketCount} mercados` : "los mercados"}
                  </Link>
                </p>
              </form>
            </div>
          </div>

          {/* Canelito asomándose por el mostrador */}
          <div className="relative z-20 order-2 -mb-3 flex justify-center md:order-1 md:-mb-4 md:justify-start">
            <div className="asoma relative w-[min(68vw,300px)] md:w-[min(34vw,440px)]">
              <motion.div
                animate={still ? undefined : { rotate: [0, -3, 0, 2.5, 0] }}
                transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1.6 }}
                style={{ transformOrigin: "50% 90%" }}
              >
                <Image
                  src="/image/canelito-cutout.png"
                  alt="Canelito, el perrito de Puestito, asomado sobre el mostrador"
                  width={880}
                  height={880}
                  priority
                  sizes="(min-width: 768px) 440px, 68vw"
                  className="h-auto w-full select-none"
                  draggable={false}
                />
              </motion.div>
            </div>
          </div>
        </div>

        {/* Mostrador */}
        <div aria-hidden className="relative z-[5] -mt-[30px] h-16 border-t-[6px] border-[#B75D29] bg-[#302D24] md:-mt-[46px] md:h-20">
          <div className="h-full bg-[repeating-linear-gradient(90deg,transparent_0_140px,rgb(247_240_228/0.05)_140px_142px)]" />
        </div>
      </section>

      {/* ─── El camino elegido ──────────────────────────────────── */}
      <div ref={pathRef} className="scroll-mt-20">
        <AnimatePresence mode="wait">
          {soy === "comprador" && <BuyerPath key="c" still={still} categories={categories} />}
          {soy === "vendedor" && <SellerPath key="v" still={still} />}
        </AnimatePresence>
      </div>
    </div>
  );
}

const stagger = (still: boolean) => ({
  hidden: {},
  show: { transition: { staggerChildren: still ? 0 : 0.09, delayChildren: still ? 0 : 0.1 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
});
const rise = (still: boolean) => ({
  hidden: still ? { opacity: 1 } : { opacity: 0, y: 22, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.7, ease: EASE } },
});

const BUYER_PHRASES = [
  "Agrega 1 kg de jitomate a mi carrito",
  "¿Dónde hay aguacate más barato?",
  "¿Qué ofertas hay hoy?",
  "¿Cómo llego al mercado?",
];

function BuyerPath({ still, categories }: { still: boolean; categories: HomeCategory[] }) {
  return (
    <motion.section
      variants={stagger(still)}
      initial="hidden"
      animate="show"
      exit="exit"
      className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:py-20"
      aria-label="Para comprar"
    >
      <div>
        <motion.h2 variants={rise(still)} className="font-display text-[clamp(1.75rem,3.6vw,2.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#302D24]">
          Recorre los pasillos
        </motion.h2>
        <motion.p variants={rise(still)} className="mt-3 max-w-[52ch] text-[#6E675A]">
          Compara precios entre puestos, arma tu pedido y recógelo en el puesto, o paga con CoDi o tarjeta.
        </motion.p>
        {categories.length > 0 && (
          <motion.ul variants={rise(still)} className="mt-7 flex flex-wrap gap-2.5">
            {categories.slice(0, 14).map((c) => (
              <li key={c.id}>
                <Link
                  href={`/categorias?categoria=${c.id}`}
                  className="inline-flex items-baseline gap-1.5 rounded-full border border-[#302D24]/15 bg-white px-4 py-2 text-[15px] font-medium text-[#302D24] transition hover:-translate-y-0.5 hover:border-[#B75D29] hover:text-[#B75D29]"
                >
                  {c.name}
                  <span className="text-xs tabular-nums text-[#6E675A]">{c.count}</span>
                </Link>
              </li>
            ))}
          </motion.ul>
        )}
        <motion.div variants={rise(still)} className="mt-8 flex flex-wrap gap-3">
          <Link href="/productos" className="inline-flex items-center gap-2 rounded-full bg-[#B75D29] px-6 py-3 font-semibold text-white transition hover:bg-[#9A4A20]">
            Ver todo el catálogo <ArrowRight size={17} aria-hidden />
          </Link>
          <Link href="/ofertas" className="inline-flex items-center gap-2 rounded-full border-2 border-[#302D24] px-6 py-3 font-semibold text-[#302D24] transition hover:bg-[#302D24] hover:text-[#F7F0E4]">
            Ofertas de hoy
          </Link>
        </motion.div>
      </div>

      <motion.div variants={rise(still)} className="rounded-[28px] bg-[#302D24] p-6 text-[#F7F0E4] md:p-8">
        <div className="flex items-center gap-3">
          <Image src="/image/canelito-avatar.png" alt="" width={44} height={44} className="h-11 w-11 rounded-full bg-[#F3E9D7] object-cover" />
          <h3 className="font-display text-xl font-bold tracking-tight">Pídeselo a Canelito</h3>
        </div>
        <p className="mt-3 text-[15px] text-[#F7F0E4]/75">
          Te busca productos, compara puestos y agrega cosas a tu carrito. Antes de hacer algo, te pregunta.
        </p>
        <ul className="mt-5 space-y-2">
          {BUYER_PHRASES.map((p) => (
            <li key={p}>
              <button
                type="button"
                onClick={() => ask(p)}
                className="group flex w-full items-center justify-between gap-3 rounded-2xl bg-[#F7F0E4]/[0.07] px-4 py-3 text-left text-[15px] transition hover:bg-[#B75D29]"
              >
                <span>“{p}”</span>
                <MessageCircle size={17} className="shrink-0 opacity-60 transition group-hover:opacity-100" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </motion.div>
    </motion.section>
  );
}

const TICKET = [
  { qty: "0.750 kg", name: "Jitomate saladette", total: "$28.00" },
  { qty: "1.250 kg", name: "Aguacate hass", total: "$81.25" },
  { qty: "1 pza", name: "Manojo de cilantro", total: "$10.00" },
];

const SELLER_ROWS = [
  { title: "Cobra con CoDi", text: "Le muestras el QR y el pago llega a tu cuenta. También efectivo, mixto o tarjeta." },
  { title: "Vende por peso o por monto", text: "“Deme 30 pesos de jamón” y Puestito calcula los gramos exactos." },
  { title: "Inventario, caja y pedidos", text: "Lo que entra, lo que sale y lo que te piden en línea, en una sola pantalla." },
  { title: "Canelito te echa la mano", text: "“Súmale 10 kilos de aguacate” o “cóbrame 2 kilos de jitomate”: lo prepara y tú confirmas." },
];

function SellerPath({ still }: { still: boolean }) {
  return (
    <motion.section
      variants={stagger(still)}
      initial="hidden"
      animate="show"
      exit="exit"
      className="bg-[#302D24] text-[#F7F0E4]"
      aria-label="Para vender"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:py-20">
        {/* Ticket de ejemplo que se imprime */}
        <motion.figure variants={rise(still)} className="relative mx-auto w-full max-w-[340px]">
          <div className="relative rounded-t-xl bg-[#FBF6EC] px-6 pb-8 pt-6 font-mono text-[13px] text-[#302D24] shadow-[0_30px_50px_-25px_rgb(0_0_0/0.7)] [mask:linear-gradient(#000_0_0)_top/100%_calc(100%-12px)_no-repeat,radial-gradient(circle_at_50%_100%,transparent_6px,#000_6.5px)_bottom/16px_12px_repeat-x]">
            <p className="text-center font-display text-lg font-extrabold tracking-tight">Puesto 14 · Doña Lupe</p>
            <p className="text-center text-[11px] text-[#6E675A]">Ticket de ejemplo</p>
            <div className="my-4 border-t border-dashed border-[#302D24]/30" />
            <ul className="space-y-2">
              {TICKET.map((l, i) => (
                <motion.li
                  key={l.name}
                  initial={still ? false : { opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: still ? 0 : 0.5 + i * 0.35, duration: 0.4, ease: EASE }}
                  className="flex justify-between gap-3"
                >
                  <span>
                    <span className="tabular-nums">{l.qty}</span> {l.name}
                  </span>
                  <span className="tabular-nums">{l.total}</span>
                </motion.li>
              ))}
            </ul>
            <div className="my-4 border-t border-dashed border-[#302D24]/30" />
            <p className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">$119.25</span>
            </p>
            <motion.p
              initial={still ? false : { opacity: 0, scale: 1.6, rotate: -18 }}
              animate={{ opacity: 1, scale: 1, rotate: -9 }}
              transition={{ delay: still ? 0 : 1.75, type: "spring", stiffness: 260, damping: 14 }}
              className="absolute right-4 top-[42%] rounded-md border-[3px] bg-[#FBF6EC]/70 border-[#2F7D4F] px-2.5 py-1 font-display text-lg font-extrabold uppercase tracking-wide text-[#2F7D4F]"
            >
              Pagado · CoDi
            </motion.p>
          </div>
        </motion.figure>

        <div>
          <motion.h2 variants={rise(still)} className="font-display text-[clamp(1.75rem,3.6vw,2.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">
            Tu puesto, en la palma de tu mano
          </motion.h2>
          <dl className="mt-8 divide-y divide-[#F7F0E4]/10 border-y border-[#F7F0E4]/10">
            {SELLER_ROWS.map((r) => (
              <motion.div key={r.title} variants={rise(still)} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
                <dt className="font-display text-lg font-bold text-[#D99D48]">{r.title}</dt>
                <dd className="text-[15px] text-[#F7F0E4]/80">{r.text}</dd>
              </motion.div>
            ))}
          </dl>
          <motion.div variants={rise(still)} className="mt-8 flex flex-wrap gap-3">
            <Link href="/puesto/registro" className="inline-flex items-center gap-2 rounded-full bg-[#B75D29] px-6 py-3 font-semibold text-white transition hover:bg-[#C96B34]">
              Registrar mi puesto <ArrowRight size={17} aria-hidden />
            </Link>
            <Link href="/puesto/login" className="inline-flex items-center gap-2 rounded-full border-2 border-[#F7F0E4]/40 px-6 py-3 font-semibold transition hover:border-[#F7F0E4] hover:bg-[#F7F0E4] hover:text-[#302D24]">
              Ya tengo cuenta
            </Link>
          </motion.div>
        </div>
      </div>
    </motion.section>
  );
}

export function MarketRow({ id, name, address, stalls }: { id: string; name: string; address: string | null; stalls: number }) {
  return (
    <Link
      href={`/mercados/${id}`}
      className="group flex items-center justify-between gap-4 py-4 transition-colors hover:text-[#B75D29]"
    >
      <span className="min-w-0">
        <span className="font-display block truncate text-xl font-bold tracking-tight">{name}</span>
        {address && (
          <span className="mt-0.5 flex items-center gap-1 truncate text-sm text-[#6E675A]">
            <MapPin size={13} aria-hidden /> {address}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-3 text-sm text-[#6E675A]">
        <span className="tabular-nums">{stalls} puestos</span>
        <ArrowRight size={18} className="transition group-hover:translate-x-1 group-hover:text-[#B75D29]" aria-hidden />
      </span>
    </Link>
  );
}
