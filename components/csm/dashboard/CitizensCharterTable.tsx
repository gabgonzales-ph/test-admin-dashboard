"use client";

import { Eye } from "lucide-react";
import { Card, CCTable } from "../ui/Tables";
import { CC1_LABELS, CC2_LABELS, CC3_LABELS, CC_EXCLUDED, type CSMStats } from "../shared";

export function CitizensCharterCard({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  return (
    <Card title="Citizen's Charter" icon={Eye}>
      <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
        <CCTable heading="CC1. Awareness" rows={stats?.cc1 ?? []} labels={CC1_LABELS} loading={loading} excluded={CC_EXCLUDED.cc1} />
        <CCTable heading="CC2. Visibility" rows={stats?.cc2 ?? []} labels={CC2_LABELS} loading={loading} excluded={CC_EXCLUDED.cc2} showExcludedNote={false} />
        <CCTable heading="CC3. Helpfulness" rows={stats?.cc3 ?? []} labels={CC3_LABELS} loading={loading} excluded={CC_EXCLUDED.cc3} showExcludedNote={false} />
      </div>
    </Card>
  );
}
