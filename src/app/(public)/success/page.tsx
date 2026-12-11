import { redirect } from "next/navigation";

// El checkout nuevo confirma el pedido en la misma pantalla; el detalle
// del pedido vive en /cuenta.
export default function SuccessRedirect() {
  redirect("/cuenta");
}
