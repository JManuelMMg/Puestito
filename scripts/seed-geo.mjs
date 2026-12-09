// Actualización one-off: geo/zona/promos de puestos demo, promoPrice
// en productos existentes y calificaciones de ejemplo.
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

const STALLS = [
  { number: "1", zone: "Pasillo A", promotion: "2x1 en aguacate hoy", lat: 19.43275, lng: -99.13305 },
  { number: "2", zone: "Pasillo A", promotion: null, lat: 19.43270, lng: -99.13335 },
  { number: "3", zone: "Pasillo B", promotion: "Descuento en tortillas", lat: 19.43245, lng: -99.13305 },
  { number: "4", zone: "Pasillo B", promotion: "Agua de sabor a $10", lat: 19.43240, lng: -99.13335 },
  { number: "5", zone: "Pasillo C", promotion: null, lat: 19.43215, lng: -99.13320 },
];

const PRODUCT_PROMOS = {
  "Aguacate": 38,
  "Tortilla de maíz kg": 19,
  "Coca-Cola 600ml": 18,
  "Agua de jamaica": 10,
  "Jitomate": 19,
};

const REVIEWS = [
  { rating: 5, comment: "Buena calidad y precios justos.", name: "María G." },
  { rating: 4, comment: "Encuentro todo fresco, a veces se agota temprano.", name: "José L." },
  { rating: 5, comment: "El puesto tiene las mejores frutas del mercado.", name: "Ana P." },
  { rating: 4, comment: "Atención amable, buena variedad.", name: "Carmen R." },
  { rating: 3, comment: "Precios un poco altos pero la calidad sí vale la pena.", name: "Luis M." },
  { rating: 5, comment: "Vuelvo cada semana, nunca me fallan.", name: "Rosa T." },
];

const market = await prisma.market.findUnique({ where: { id: "seed-market-central" } });
if (!market) throw new Error("Mercado seed no encontrado");

for (let i = 0; i < STALLS.length; i++) {
  const d = STALLS[i];
  const stall = await prisma.stall.findUnique({
    where: { marketId_number: { marketId: market.id, number: d.number } },
  });
  if (!stall) continue;
  await prisma.stall.update({
    where: { id: stall.id },
    data: {
      zone: d.zone,
      latitude: new Prisma.Decimal(d.lat),
      longitude: new Prisma.Decimal(d.lng),
      promotion: d.promotion,
    },
  });

  // promoPrice en productos existentes
  for (const [name, promo] of Object.entries(PRODUCT_PROMOS)) {
    const p = await prisma.product.findFirst({ where: { stallId: stall.id, name } });
    if (p) {
      await prisma.product.update({ where: { id: p.id }, data: { promoPrice: new Prisma.Decimal(promo) } });
    }
  }

  // reviews si no hay
  const count = await prisma.stallReview.count({ where: { stallId: stall.id } });
  if (count === 0) {
    const n = 2 + (i % 3);
    for (let r = 0; r < n; r++) {
      const rev = REVIEWS[(i * 2 + r) % REVIEWS.length];
      await prisma.stallReview.create({
        data: {
          stallId: stall.id,
          rating: rev.rating,
          comment: rev.comment,
          authorName: rev.name,
          createdAt: new Date(Date.now() - (r * 3 + i) * 86400_000),
        },
      });
    }
  }
  console.log(`Puesto ${d.number} actualizado`);
}

console.log("Listo.");
await prisma.$disconnect();
