import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// El área de cuenta Bagisto fue reemplazada por /cuenta (API REST propia).
export default function AccountLayout() {
  redirect("/cuenta");
}
