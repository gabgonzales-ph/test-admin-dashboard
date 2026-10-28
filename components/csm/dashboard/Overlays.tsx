"use client";

import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { ActionsFab, type FabAction } from "../ui/ActionsFab";
import { InsightsPanel } from "../ui/InsightsPanel";
import { GenerateQr } from "../ui/QrModal";
import type { Mode, Office } from "../shared";

// Everything that floats above the page: the Actions menu, the Insights panel and the QR modal.
export function DashboardOverlays({
  fabActions, fabRef, showInsights, mode, officeId, dateFrom, dateTo, scopeLabel, onCloseInsights,
  showQr, offices, onCloseQr,
}: {
  fabActions: FabAction[];
  fabRef: RefObject<HTMLButtonElement | null>;
  showInsights: boolean;
  mode: Mode;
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
      {typeof document !== "undefined" &&
        createPortal(<ActionsFab actions={fabActions} buttonRef={fabRef} />, document.body)}

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {showInsights && mode === "current" && (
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
