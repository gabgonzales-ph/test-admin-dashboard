// components/csm/dashboard/fabActions.ts
import { FileDown, LayoutDashboard, List, Podium, QrCode } from "lucide-react";
import { GeminiIcon, type FabAction } from "../ui/ActionsFab";
import type { Mode } from "../shared";
import type { DashboardView } from "./types";

// Floating menu entries. Archived years only get the QR action (no insights/ratings/logs);
// restricted users have no ranking view.
export function buildFabActions(args: {
  mode: Mode;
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
  const { mode, restricted, view, loading, exporting, onInsights, onToggleRanking, onToggleLogs, onQr, onDownloadForm } = args;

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

// 
  if (mode === "archive") return [formAction, qrAction];

  return [
    // { id: "insights", label: "Insights and Suggestions", icon: GeminiIcon, onSelect: onInsights },
    ...(restricted
      ? []
      : [{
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
