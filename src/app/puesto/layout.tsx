import { StaffShell } from "@/components/puestito/StaffShell";

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell mode="merchant">{children}</StaffShell>;
}
