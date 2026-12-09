import { prisma } from "@/lib/prisma";

export async function audit(entry: {
  actorId?: string | null;
  organizationId?: string | null;
  marketId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        organizationId: entry.organizationId ?? null,
        marketId: entry.marketId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata as object,
        ipAddress: entry.ipAddress,
      },
    });
  } catch (e) {
    console.error("audit_log_failed", e);
  }
}
