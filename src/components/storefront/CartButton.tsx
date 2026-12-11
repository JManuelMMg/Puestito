"use client";

import Link from "next/link";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import { useCartCount } from "@/lib/storefront/use-cart-count";

export default function CartButton({ className }: { className?: string }) {
  const count = useCartCount();
  return (
    <Link
      href="/cart"
      aria-label="Carrito"
      className={`relative flex items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-700 h-10 w-10 ${className ?? ""}`}
    >
      <ShoppingCartIcon className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
