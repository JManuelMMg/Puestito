import { redirect } from "next/navigation";

// Las URLs de producto ahora usan el id propio: /producto/[id].
export default function ProductRedirect() {
  redirect("/productos");
}
