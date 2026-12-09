import { StaffShell } from "@/components/puestito/StaffShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell mode="admin">{children}</StaffShell>;
}
