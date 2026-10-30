const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_RE = /^[0-9+\-()\s]+$/;

// Returns the trimmed value, or null when blank.
export const cleanOptional = (v: string | undefined | null) => {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
};

export const isValidEmail = (v: string) => v.length <= 254 && EMAIL_RE.test(v);

export const isValidContactNo = (v: string) => {
  if (!PHONE_CHARS_RE.test(v)) return false;
  const digits = v.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 12 && v.length <= 50;
};