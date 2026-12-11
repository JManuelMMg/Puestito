import { ReactNode } from "react";
import Footer from "@/components/layout/footer";
import Navbar from "@/components/layout/navbar";
import { ChatWidget } from "@/components/puestito/chat/ChatWidget";

// Render dynamically so builds don't fail when the database is unreachable;
// pages degrade gracefully via their own error handling.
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
      <ChatWidget context="storefront" />
    </main>
  );
}
