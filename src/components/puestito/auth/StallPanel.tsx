"use client";

import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/components/puestito/BrandLogo";

/**
 * Frente del puesto para las pantallas de acceso: toldo, mostrador y Canelito.
 * `hide` hace que Canelito se agache detrás del mostrador (al escribir la
 * contraseña: "no estoy viendo").
 */
export function StallPanel({
  title,
  lines,
  hide,
  homeHref = "/",
}: {
  title: string;
  lines: string[];
  hide: boolean;
  homeHref?: string;
}) {
  return (
    <aside className="relative isolate flex flex-col overflow-hidden bg-[#302D24] text-[#F7F0E4]">
      <div aria-hidden>
        <div className="toldo h-6 lg:h-9" />
        <div className="toldo-orilla" />
      </div>

      <div className="relative z-10 flex flex-1 flex-col px-6 pb-0 pt-5 lg:px-12 lg:pt-10">
        <Link href={homeHref} className="flex w-fit items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B75D29]/40">
          <BrandLogo size={40} onDark />
          <span className="font-display text-xl font-bold tracking-tight">Puestito</span>
        </Link>

        <div className="hidden max-w-md lg:mt-16 lg:block">
          <h2 className="entra font-display text-balance text-[clamp(2.25rem,3.6vw,3.25rem)] font-extrabold leading-[0.98] tracking-[-0.035em]">
            {title}
          </h2>
          <ul className="mt-8 space-y-3 border-t border-[#F7F0E4]/10 pt-6">
            {lines.map((l, i) => (
              <li
                key={l}
                className="entra flex gap-3 text-[15px] leading-snug text-[#F7F0E4]/80"
                style={{ ["--d" as string]: `${0.15 + i * 0.08}s` }}
              >
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#D99D48]" />
                {l}
              </li>
            ))}
          </ul>
        </div>

        {/* Canelito sobre el mostrador */}
        <div className="relative mt-auto flex justify-center pt-4 lg:justify-start lg:pt-10">
          <div className="asoma relative w-[150px] lg:w-[min(24vw,320px)]">
            <div
              className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
              style={{ transform: hide ? "translateY(58%)" : "translateY(0)" }}
            >
              <Image
                src="/image/canelito-cutout.png"
                alt={hide ? "Canelito agachado, sin mirar tu contraseña" : "Canelito asomado sobre el mostrador"}
                width={520}
                height={520}
                priority
                sizes="(min-width: 1024px) 320px, 150px"
                className="-mb-2 h-auto w-full select-none"
                draggable={false}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mostrador */}
      <div aria-hidden className="relative z-20 h-10 border-t-[6px] border-[#B75D29] bg-[#24221B] lg:h-16" />
    </aside>
  );
}

/** Campo con etiqueta para las pantallas de acceso. */
export function AuthField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-[#302D24]">{label}</span>
      {children}
    </label>
  );
}

export const authInputCls =
  "w-full rounded-2xl border-2 border-[#302D24]/12 bg-white px-4 py-3.5 text-[16px] text-[#302D24] caret-[#B75D29] placeholder:text-[#6E675A]/60 transition-[border-color,box-shadow] focus:border-[#B75D29] focus:outline-none focus:ring-4 focus:ring-[#B75D29]/15";
