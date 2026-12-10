import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { toStripeMinorUnits } from "./money";

describe("toStripeMinorUnits", () => {
  it("converts MXN decimal values to exact cents", () => {
    expect(toStripeMinorUnits(new Prisma.Decimal("25.40"))).toBe(2540);
  });

  it("rejects amounts that Stripe cannot charge", () => {
    expect(() => toStripeMinorUnits(new Prisma.Decimal("0"))).toThrow();
    expect(() => toStripeMinorUnits(new Prisma.Decimal("1.234"))).toThrow();
  });
});
