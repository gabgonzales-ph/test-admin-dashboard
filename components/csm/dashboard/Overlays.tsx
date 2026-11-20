"use client";

import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { ActionsFab, type FabAction } from "../ui/ActionsFab";
import { InsightsPanel } from "../ui/InsightsPanel";
import { GenerateQr } from "../ui/qrmodal";
import type { Office } from "../shared";

// Everything that floats above the page: the Actions menu, the Insights panel and the QR modal.
// Insights covers the current year only, so the panel never opens for a past year.
export function DashboardOverlays({
  fabActions, fabRef, showInsights, pastYear, officeId, dateFrom, dateTo, scopeLabel, onCloseInsights,
  showQr, offices, onCloseQr, fabVisible = true,
}: {
  // The menu is portaled to <body>, so a hidden tab panel does not hide it. Only the active tab shows its menu.
  fabVisible?: boolean;
  fabActions: FabAction[];
  fabRef: RefObject<HTMLButtonElement | null>;
  showInsights: boolean;
  pastYear: boolean;
  officeId: string;
  dateFrom: string;
  dateTo: string;
  scopeLabel: string;
  onCloseInsights: () => void;
  showQr: boolean;
  offices: Office[];
  onCloseQr: () => void;
}) {
  return (
    <>
      {fabVisible && typeof document !== "undefined" &&
        createPortal(<ActionsFab actions={fabActions} buttonRef={fabRef} />, document.body)}

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {showInsights && !pastYear && (
              <InsightsPanel
                key="insights"
                officeId={officeId}
                dateFrom={dateFrom}
                dateTo={dateTo}
                scopeLabel={scopeLabel}
                onClose={onCloseInsights}
              />
            )}
          </AnimatePresence>,
          document.body,
        )}

      {showQr && <GenerateQr offices={offices} onClose={onCloseQr} />}
    </>
  );
}