import Image from "next/image";
import clsx from "clsx";

/**
 * Logo oficial de Puestito (src/assets/img/ico/ico.jpg → public/brand/logo-transparent.png).
 * `onDark` le pone un disco claro detrás para que el trazo café se lea sobre fondos oscuros.
 */
export function BrandLogo({
  size = 36,
  onDark = false,
  className,
}: {
  size?: number;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-grid shrink-0 place-items-center rounded-full",
        onDark && "bg-[#FFF9ED] p-0.5 shadow-sm",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src="/brand/logo-transparent.png"
        alt="Puestito"
        width={size * 2}
        height={size * 2}
        className="h-full w-full object-contain"
        priority
      />
    </span>
  );
}
