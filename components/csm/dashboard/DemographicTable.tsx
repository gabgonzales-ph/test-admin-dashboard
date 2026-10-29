"use client";

import { Users2 } from "lucide-react";
import { Card, DemoTable } from "../ui/tables";
import { AGE_LABELS, titleCase, type CSMStats } from "../shared";

export function DemographicCard({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  return (
    <Card title="Demographic Profile" icon={Users2}>
      <div className="flex flex-col divide-y divide-slate-100">
        <DemoTable
          label="Age"
          rows={(stats?.age ?? []).map((r) => [AGE_LABELS[r.bucket] ?? r.bucket, r.external, r.internal, r.total])}
          loading={loading}
        />
        <DemoTable
          label="Sex"
          rows={(stats?.sex ?? []).map((r) => [titleCase(r.sex), r.external, r.internal, r.total])}
          loading={loading}
        />
        <DemoTable
          label="Customer type"
          rows={(stats?.customer_type ?? []).map((r) => [titleCase(r.client_type), r.external, r.internal, r.total])}
          loading={loading}
        />
      </div>
    </Card>
  );
}
