import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/utils/auth";
import AccountClient from "./AccountClient";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mi cuenta — Puestito" };

export default async function CuentaPage() {
  const session = await getServerSession(authOptions);
  if (!session?.puestito?.userId) {
    redirect("/ingresar?next=/cuenta");
  }
  return <AccountClient />;
}
