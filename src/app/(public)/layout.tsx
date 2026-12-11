import { ReactNode } from "react";
import StoreShell from "@/components/puestito/StoreShell";

// Render dynamically so builds don't fail when the database is unreachable;
// pages degrade gracefully via their own error handling.
export const dynamic = "force-dynamic";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <StoreShell>{children}</StoreShell>;
}
