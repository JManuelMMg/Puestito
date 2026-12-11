import { displayFont } from "@/app/fonts";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className={displayFont.variable}>{children}</div>;
}
