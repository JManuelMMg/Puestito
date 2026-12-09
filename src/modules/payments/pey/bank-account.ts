import { prisma } from "@/lib/prisma";
import { isValidClabe, encrypt } from "@/lib/crypto";
import { PeyClient, PeyError } from "./client";
import { StallStatus } from "@prisma/client";

/**
 * Alta de cuentas bancarias de comerciantes.
 * - Valida CLABE localmente.
 * - Registra en PEY (POST /bank-account); el estado codiStatus evoluciona
 *   vía webhook `bank.account.updated`.
 * - Nunca guarda la CLABE completa en claro: solo últimos 4 + cifrada.
 */
export async function registerBankAccount(input: {
  merchantId: string;
  alias: string;
  holderName: string;
  clabe: string;
  entity: "PERSON" | "BUSINESS";
  taxId?: string;
}) {
  const clabe = input.clabe.replace(/\s/g, "");
  if (!isValidClabe(clabe)) {
    throw new PeyError("CLABE inválida (18 dígitos, verificador incorrecto)", 400);
  }

  const merchant = await prisma.merchant.findUniqueOrThrow({
    where: { id: input.merchantId },
    include: { bankAccounts: true },
  });

  const pey = await PeyClient.registerBankAccount({
    alias: input.alias,
    name: input.holderName,
    clabe,
    entity: input.entity,
    taxId: input.taxId,
  });

  const account = await prisma.merchantBankAccount.create({
    data: {
      merchantId: input.merchantId,
      peyAccountId: pey.id,
      bankName: "", // PEY no devuelve banco en el alta; se completa con webhook/consulta
      clabeLast4: clabe.slice(-4),
      clabeEncrypted: encrypt(clabe),
      holderName: input.holderName,
      entity: input.entity,
      taxId: input.taxId,
      codiStatus:
        pey.codiStatus === "ACTIVE"
          ? "ACTIVE"
          : pey.codiStatus === "ERROR"
            ? "ERROR"
            : "PROCESSING",
      isDefault: merchant.bankAccounts.length === 0,
    },
  });

  // El puesto queda en validación bancaria hasta que PEY confirme ACTIVE.
  await prisma.stall.update({
    where: { id: merchant.stallId },
    data: { status: StallStatus.BANK_VALIDATION_PENDING },
  });

  return account;
}

export async function syncBankAccountStatus(peyAccountId: string) {
  const account = await prisma.merchantBankAccount.findUnique({
    where: { peyAccountId },
  });
  if (!account) return null;

  const pey = await PeyClient.getBankAccount(peyAccountId);
  const status =
    pey.codiStatus === "ACTIVE"
      ? "ACTIVE"
      : pey.codiStatus === "ERROR"
        ? "ERROR"
        : "PROCESSING";

  const updated = await prisma.merchantBankAccount.update({
    where: { id: account.id },
    data: { codiStatus: status as never },
  });

  const merchant = await prisma.merchant.findUnique({
    where: { id: account.merchantId },
  });
  if (merchant) {
    const hasActive = await prisma.merchantBankAccount.count({
      where: { merchantId: merchant.id, codiStatus: "ACTIVE" },
    });
    await prisma.stall.update({
      where: { id: merchant.stallId },
      data: {
        status:
          status === "ACTIVE" && hasActive > 0
            ? StallStatus.ACTIVE
            : status === "ERROR"
              ? StallStatus.BANK_VALIDATION_ERROR
              : StallStatus.BANK_VALIDATION_PENDING,
      },
    });
  }
  return updated;
}
