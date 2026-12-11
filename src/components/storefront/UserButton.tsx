"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { UserCircleIcon } from "@heroicons/react/24/outline";

export default function UserButton() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <div className="h-10 w-10 rounded-md bg-neutral-100 animate-pulse" />;
  }

  const authed = Boolean(session?.puestito?.userId);
  const name = session?.user?.name ?? "";
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  return (
    <Link
      href={authed ? "/cuenta" : "/ingresar"}
      aria-label={authed ? "Mi cuenta" : "Iniciar sesión"}
      className="flex items-center justify-center h-10 w-10 rounded-md border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
    >
      {authed ? (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
          {initial}
        </span>
      ) : (
        <UserCircleIcon className="h-5 w-5" />
      )}
    </Link>
  );
}
