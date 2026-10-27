import { RefreshCw } from "lucide-react";

export function ActionButton({
  label, onClick, generating, retryIn,
}: { label: string; onClick: () => void; generating: boolean; retryIn: number }) {
  const waiting = retryIn > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={generating || waiting}
      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${generating ? "animate-spin" : ""}`} aria-hidden="true" />
      {generating ? "Generating…" : waiting ? `Please wait ${retryIn}s` : label}
    </button>
  );
}