import { NextRequest } from "next/server";
import { ok, fail, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { loadReceipt, receiptToken } from "@/lib/receipt";

export const dynamic = "force-dynamic";

/** GET /api/v1/sales/[id]/receipt — ticket digital de una venta del propio puesto. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionFromRequest(req, "sale:read");
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const receipt = await loadReceipt(id);
  if (!receipt || !canAccessStall(auth.principal, receipt.stall.id)) return fail("Venta no encontrada", 404);

  const token = receiptToken(id);
  return ok({ receipt, verifyPath: token ? `/comprobante/${id}?t=${token}` : null });
}
