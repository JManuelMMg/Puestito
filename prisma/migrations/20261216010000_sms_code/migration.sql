-- Código por SMS al crear cuenta y al entrar (administradores y vendedores).
ALTER TABLE "User" ADD COLUMN "securityPhone" TEXT;
ALTER TABLE "User" ADD COLUMN "securityPhoneVerifiedAt" TIMESTAMP(3);

CREATE TABLE "AuthChallenge" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuthChallenge_subject_createdAt_idx" ON "AuthChallenge"("subject", "createdAt");
CREATE INDEX "AuthChallenge_createdAt_idx" ON "AuthChallenge"("createdAt");
