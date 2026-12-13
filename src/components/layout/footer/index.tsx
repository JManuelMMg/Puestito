import Link from "next/link";
import LogoIcon from "@components/common/icons/LogoIcon";

const COMPANY_NAME = process.env.COMPANY_NAME || "Puestito";

const FOOTER_LINKS = [
  {
    title: "Comprar",
    links: [
      { label: "Productos", href: "/productos" },
      { label: "Ofertas", href: "/ofertas" },
      { label: "Categorías", href: "/categorias" },
      { label: "Buscar", href: "/search" },
    ],
  },
  {
    title: "Puestito",
    links: [
      { label: "Mercados", href: "/mercados" },
      { label: "Vender en Puestito", href: "/puesto/registro" },
      { label: "Mi cuenta", href: "/cuenta" },
      { label: "Iniciar sesión", href: "/ingresar" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { label: "Preguntas frecuentes", href: "/ayuda" },
      { label: "Contáctanos", href: "/ayuda#contacto" },
    ],
  },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-neutral-200 text-sm text-selected-black dark:border-neutral-700 dark:text-selected-white">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col justify-between gap-8 px-6 py-12 md:flex-row">
        <div className="flex flex-col gap-3">
          <Link href="/" aria-label="Ir al inicio">
            <LogoIcon />
          </Link>
          <p className="max-w-xs text-neutral-500 dark:text-neutral-400">
            Compra directo en mercados y tianguis. Pide en línea y recoge en el puesto.
          </p>
        </div>
        <div className="flex gap-12">
          {FOOTER_LINKS.map((col) => (
            <div key={col.title} className="flex flex-col gap-2">
              <p className="font-semibold text-selected-black dark:text-selected-white">{col.title}</p>
              {col.links.map((l) => (
                <Link
                  key={l.href + l.label}
                  href={l.href}
                  className="text-neutral-500 hover:text-selected-black dark:text-neutral-400 dark:hover:text-white"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-neutral-200 py-6 dark:border-neutral-700">
        <p className="text-center text-neutral-500 dark:text-neutral-400">
          © {year} {COMPANY_NAME}. Todos los derechos reservados.
        </p>
      </div>
    </footer>
  );
}
