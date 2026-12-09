import LoginForm from "@components/customer/LoginForm";
import { generateMetadataForPage } from "@utils/helper";
import { staticSeo } from "@utils/metadata";
import { SessionManager } from "@/providers";
import { redirect } from "next/navigation";


export const revalidate = 60;

export async function generateMetadata() {
  return generateMetadataForPage("", staticSeo.login);
}

export default function LoginPage() {
  // Sin backend Bagisto no existe login de clientes: usar el de Puestito.
  if (!process.env.NEXT_PUBLIC_BAGISTO_ENDPOINT) {
    redirect("/puesto/login");
  }

  return (
    <SessionManager>
      <LoginForm />
    </SessionManager>
  );
}
