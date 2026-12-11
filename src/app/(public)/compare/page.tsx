import { redirect } from "next/navigation";

// La comparación de productos era una función Bagisto sin equivalente;
// se conserva el catálogo como destino.
export default function CompareRedirect() {
  redirect("/productos");
}
