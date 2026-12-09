import "./globals.css";
import type { Metadata } from "next";
import { GlobalProviders } from "@/providers";
import { ErrorBoundary } from "@/components/error/ErrorBoundary";
import { ServiceWorkerRegister } from "@/components/puestito/ServiceWorkerRegister";
import clsx from "clsx";

export const metadata: Metadata = {
  title: {
    default: "Puestito — El poder de tu negocio, en la palma de tu mano",
    template: "%s · Puestito",
  },
  description:
    "Plataforma fintech para mercados populares de México: cobra con CoDi, controla tu caja e inventario y haz crecer tu puesto.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={clsx(
        "min-h-screen font-outfit text-foreground bg-background antialiased"
      )}>
        <main>
          <ErrorBoundary>
            <GlobalProviders>{children}</GlobalProviders>
          </ErrorBoundary>
        </main>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
