import StoreShell from "@/components/puestito/StoreShell";
import { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return <StoreShell>{children}</StoreShell>;
}
