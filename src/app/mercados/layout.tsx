import StoreShell from "@/components/puestito/StoreShell";

export const metadata = {
  title: { default: "Puestito Mercados", template: "%s · Puestito Mercados" },
};

export default function MercadosLayout({ children }: { children: React.ReactNode }) {
  return <StoreShell>{children}</StoreShell>;
}
