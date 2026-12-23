import type { LucideIcon } from "lucide-react";
import { choiceBtnClass } from "./content";

// Shared control for CC/SQD single-choice questions.
export function RadioGroup({
  title, options, value, onChange, disabled, compact, helperText, fieldRef, errorText,
}: {
  title: string;
  options: { value: number; label: string; icon?: LucideIcon; iconTone?: string }[];
  value: number | null;
  // null = the selected answer was clicked again, which clears it.
  onChange: (value: number | null) => void;
  disabled?: boolean;
  compact?: boolean;
  helperText?: string;
  fieldRef?: (el: HTMLDivElement | null) => void;
  errorText?: string;
}) {
  return (
    <div ref={fieldRef} className={disabled ? "opacity-50" : ""}>
      <p className="mb-2 text-[13px] font-medium leading-relaxed text-gray-700">
        {title}
      </p>
      {helperText && <p className="mb-2 text-[12px] text-gray-400">{helperText}</p>}
      <div className={`grid gap-2 ${compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1"}`}>
        {options.map((opt) => {
          const selected = value === opt.value;
          const Icon = opt.icon;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onChange(selected ? null : opt.value)}
              className={choiceBtnClass(selected, disabled)}
            >
              {Icon ? (
                <span className="flex w-full flex-col items-center gap-1.5 text-center">
                  <Icon
                    aria-hidden="true"
                    className={`h-6 w-6 transition-colors duration-150 ${
                      selected ? opt.iconTone ?? "text-emerald-600" : "text-gray-400"
                    }`}
                  />
                  {opt.label}
                </span>
              ) : (
                opt.label
              )}
            </button>
          );
        })}
      </div>
      {errorText && <p className="mt-1.5 text-[12px] text-red-600">{errorText}</p>}
    </div>
  );
}

export default RadioGroup;