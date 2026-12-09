import { ReactNode } from "react";
import Footer from "@/components/layout/footer";
import Navbar from "@/components/layout/navbar";

// The Bagisto storefront requires a running Bagisto GraphQL backend.
// Render dynamically so builds don't fail when it is unreachable; pages
// degrade gracefully via their own error handling.
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main>
      <Navbar />
      <div className="mx-auto min-h-[calc(100vh-580px)] w-full">
        {children}
      </div>
      <Footer />
    </main>
  );
}
