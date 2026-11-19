// components/csm/dashboard/fabActions.ts
import { FileDown, LayoutDashboard, List, Podium, QrCode } from "lucide-react";
import { GeminiIcon, type FabAction } from "../ui/ActionsFab";
import type { DashboardView } from "./types";

// Floating menu entries. Every year is read from the live records, so ratings, logs,
// the form and the QR are available for past years too. Restricted users have no ranking view.
// Insights covers the current year only (the panel itself is guarded in Overlays.tsx).
export function buildFabActions(args: {
  pastYear: boolean;
  restricted: boolean;
  view: DashboardView;
  loading: boolean;
  exporting: boolean;
  onInsights: () => void;
  onToggleRanking: () => void;
  onToggleLogs: () => void;
  onQr: () => void;
  onDownloadForm: () => void;
}): FabAction[] {
  const { pastYear, restricted, view, loading, exporting, onInsights, onToggleRanking, onToggleLogs, onQr, onDownloadForm } = args;

  const qrAction: FabAction = {
    id: "qr",
    label: "Generate CSM QR",
    icon: QrCode,
    onSelect: onQr,
    disabled: exporting,
  };

  const formAction: FabAction = {
    id: "download-form",
    label: "Download CSM Form",
    icon: FileDown,
    onSelect: onDownloadForm,
  };

  return [
    // Currently switched off. When re-enabling, keep it current-year only:
    // ...(pastYear ? [] : [{ id: "insights", label: "Insights and Suggestions", icon: GeminiIcon, onSelect: onInsights } satisfies FabAction]),
    ...(restricted
      ? 
      []
      :
       [
        {
          id: "ratings",
          label: view === "ranking" ? "Back to Dashboard" : "View Office Ratings",
          icon: view === "ranking" ? LayoutDashboard : Podium,
          onSelect: onToggleRanking,
          disabled: loading,
          active: view === "ranking",
        } satisfies FabAction]),
    {
      id: "logs",
      label: view === "logs" ? "Back to Dashboard" : "Response Logs",
      icon: view === "logs" ? LayoutDashboard : List,
      onSelect: onToggleLogs,
      active: view === "logs",
    },
    formAction,
    qrAction,
  ];
}