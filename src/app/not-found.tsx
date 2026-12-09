import Link from "next/link";

export const dynamic = "force-static";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FFF9ED] px-6 text-center text-[#202923]">
      <p className="text-6xl font-bold text-[#159B67]">404</p>
      <h1 className="mt-4 text-2xl font-semibold">Esta página no existe</h1>
      <p className="mt-2 text-stone-600">
        Puede que el puesto se haya movido de lugar.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-xl bg-[#159B67] px-6 py-3 text-sm font-semibold text-white hover:bg-[#116149]"
      >
        Volver al inicio
      </Link>
    </main>
  );
}
