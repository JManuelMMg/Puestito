"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, PageHeader, Stat, Spinner, EmptyState, Badge, fmtMXN } from "@/components/puestito/ui";
import { readJson, networkFail } from "@/lib/fetch";
import TelegramCard from "@/components/puestito/TelegramCard";
import TwoFactorCard from "@/components/puestito/TwoFactorCard";

export default function AdminDashboard() {
  const [orgs, setOrgs] = useState<{ id: string; name: string; slug: string; _count: { markets: number } }[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string; status: string; organization: { name: string }; _count: { stalls: number } }[]>([]);
  const [analytics, setAnalytics] = useState<{ totals: { revenue: string; salesCount: number } } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/organizations").then(readJson, networkFail),
      fetch("/api/v1/markets").then(readJson, networkFail),
      fetch("/api/v1/analytics").then(readJson, networkFail),
    ]).then(([o, m, a]) => {
      if (o.ok) setOrgs(o.data.organizations);
      if (m.ok) setMarkets(m.data.markets);
      if (a.ok) setAnalytics(a.data);
      setLoading(false);
    });
  }, []);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <PageHeader title="Panel de administración" subtitle="Organizaciones, mercados y actividad comercial" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Organizaciones" value={String(orgs.length)} />
        <Stat label="Mercados" value={String(markets.length)} />
        <Stat label="Puestos" value={String(markets.reduce((a, m) => a + m._count.stalls, 0))} />
        <Stat label="Ventas (30d)" value={analytics ? fmtMXN(analytics.totals.revenue) : "—"} accent />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4D8C3]">
            <h2 className="font-bold">Mercados</h2>
            <Link href="/admin/mercados" className="text-sm text-[#B75D29] font-medium">Ver todos →</Link>
          </div>
          {markets.length === 0 ? <EmptyState title="Sin mercados" /> : (
            <ul className="divide-y divide-[#EFE3C9]">
              {markets.slice(0, 8).map((m) => (
                <li key={m.id}>
                  <Link href={`/admin/mercados/${m.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-stone-50">
                    <div>
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs text-stone-400">{m.organization.name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-stone-400">{m._count.stalls} puestos</span>
                      <Badge tone={m.status === "ACTIVE" ? "green" : "yellow"}>{m.status}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4D8C3]">
            <h2 className="font-bold">Organizaciones</h2>
            <Link href="/admin/mercados?new=org" className="text-sm text-[#B75D29] font-medium">+ Nueva</Link>
          </div>
          {orgs.length === 0 ? <EmptyState title="Sin organizaciones" /> : (
            <ul className="divide-y divide-[#EFE3C9]">
              {orgs.map((o) => (
                <li key={o.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">{o.name}</p>
                    <p className="text-xs text-stone-400">/{o.slug}</p>
                  </div>
                  <span className="text-xs text-stone-400">{o._count.markets} mercados</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <TwoFactorCard />
        <TelegramCard admin />
      </div>
    </div>
  );
}
