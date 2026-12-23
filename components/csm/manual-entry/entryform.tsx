"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Send } from "lucide-react";
import { RadioGroup } from "./RadioGroup";
import {
  CC2_NA_VALUE, CC3_NA_VALUE, CONTENT, LANG_LABELS, SQD_CANONICAL, SQD_ICONS, blankForm,
  choiceBtnClass, extractArray, inputClass, orderSqdOptions, type Lang,
} from "./content";
import { useEntryLang } from "./useEntryLang";
import { isValidContactNo, isValidEmail, sanitizeContactNo } from "@/lib/csm/csmContact";
import { bumpCsmData } from "@/lib/csm/csmData";
import type { ClientType, FieldError, FormState, PsgcOption, Sex } from "./types";

const SQD_KEYS = ["sqd0","sqd1","sqd2","sqd3","sqd4","sqd5","sqd6","sqd7","sqd8"] as const;

const todayManila = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <h3 className="mb-4 text-sm font-semibold text-slate-900">{title}</h3>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

export function LangToggle({
  lang, onChange, label, hideLabelOnPhones = false,
}: { lang: Lang; onChange: (l: Lang) => void; label: string; hideLabelOnPhones?: boolean }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <span className={`text-[12px] text-slate-500 ${hideLabelOnPhones ? "max-sm:hidden" : ""}`}>{label}</span>
      <div role="group" aria-label={label}
        className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium">
        {(["en", "tl"] as Lang[]).map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => onChange(l)}
            className={`px-3 py-1.5 transition-colors ${
              lang === l ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}>
            {LANG_LABELS[l]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EntryForm({
  services, onSaved, lang: langProp, onLangChange,
}: {
  services: string[];
  onSaved: (controlNo: string | null) => void;
  // Pass both to control the language from outside (for example a toggle in the page header).
  // The form then hides its own toggle. Leave them out to keep the toggle inside the form.
  lang?: Lang;
  onLangChange?: (l: Lang) => void;
}) {
  // Display language only. Everything sent to the server stays language-independent
  // (English SQD phrases, numeric CC codes, clientType / sex keys).
  const [ownLang, setOwnLang] = useEntryLang();
  const external = langProp !== undefined && onLangChange !== undefined;
  const lang = external ? langProp : ownLang;
  const setLang = external ? onLangChange : setOwnLang;
  const t = CONTENT[lang];

  const [form, setForm] = useState<FormState>(blankForm);
  const [view, setView] = useState<"edit" | "review">("edit");
  const [regions, setRegions] = useState<PsgcOption[]>([]);
  const [loadingRegions, setLoadingRegions] = useState(true);
  const [regionError, setRegionError] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [hasSaved, setHasSaved] = useState(false);

  // Synchronous lock against double submits. `submitting` is state, so two fast clicks can both
  // see it as false before the re-render disables the button; a ref changes immediately.
  const inFlight = useRef(false);

  const topRef = useRef<HTMLDivElement>(null);
  const fieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const registerField = (name: string) => (el: HTMLDivElement | null) => { fieldRefs.current[name] = el; };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/psgc/regions")
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => { if (!cancelled) setRegions(extractArray<PsgcOption>(d)); })
      .catch(() => { if (!cancelled) setRegionError(true); })
      .finally(() => { if (!cancelled) setLoadingRegions(false); });
    return () => { cancelled = true; };
  }, []);

  // CC1 = 4: CC2 and CC3 are N/A and locked, same as the public form.
  const cc1NotAware = form.cc1 === 4;
  // Moving away from 4 (or clearing CC1) also removes the automatic N/A marks. Nothing forces the
  // encoder to answer CC2 and CC3 again, so a leftover N/A would be saved as the client's answer.
  const setCc1 = (v: number | null) => {
    setForm((p) => {
      if (v === 4) return { ...p, cc1: v, cc2: CC2_NA_VALUE, cc3: CC3_NA_VALUE };
      if (p.cc1 === 4) return { ...p, cc1: v, cc2: null, cc3: null };
      return { ...p, cc1: v };
    });
    setFieldError((p) => (p && (p.field === "cc1" || p.field === "form") ? null : p));
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((p) => ({ ...p, [key]: value }));
    setFieldError((p) => (p && (p.field === key || p.field === "form") ? null : p));
  };

  // No field is required. This only checks the values that were filled in, and that the form
  // isn't empty (the date alone doesn't count). The server applies the same rules.
  const error = useMemo((): FieldError | null => {
    if (form.transactionDate > todayManila()) return { field: "transactionDate", message: t.errFutureDate };
    if (form.age && (Number(form.age) < 1 || Number(form.age) > 129)) return { field: "age", message: t.errAge };
    if (form.contactNo.trim() && !isValidContactNo(form.contactNo.trim()))
      return { field: "contactNo", message: t.errContactNo };
    if (form.email.trim() && !isValidEmail(form.email.trim()))
      return { field: "email", message: t.errEmail };
    const empty = Object.entries(form).every(([k, v]) =>
      k === "transactionDate" || v === null || (typeof v === "string" && v.trim() === ""));
    if (empty) return { field: "form", message: t.errEmptyForm };
    return null;
  }, [form, t]);

  // Re-translate a validation message that is already on screen when the language changes.
  useEffect(() => {
    setFieldError((p) => (p && error && p.field === error.field ? error : p));
  }, [error]);

  // Scroll the whole page to the very top: the window, plus any scrollable
  // ancestor (the dashboard layout may scroll inside its own container).
  const scrollTop = () => {
    let el: HTMLElement | null = topRef.current?.parentElement ?? null;
    while (el) {
      if (el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) {
        el.scrollTo({ top: 0, behavior: "smooth" });
      }
      el = el.parentElement;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Switching between the form and the review screen swaps in a different
  // element, so scrolling in the same tick targets the element that is about
  // to be replaced. Flag the scroll here and run it after the new view renders.
  const scrollAfterViewChange = useRef(false);
  useEffect(() => {
    if (!scrollAfterViewChange.current) return;
    scrollAfterViewChange.current = false;
    scrollTop();
  }, [view]);

  const goReview = () => {
    if (error) {
      setFieldError(error);
      fieldRefs.current[error.field]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setFieldError(null);
    setServerError("");
    scrollAfterViewChange.current = true;
    setView("review");
  };

  const submit = async () => {
    if (error || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setServerError("");
    try {
      const res = await fetch("/api/csm-response/written", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Blank items are left out of the request; the server saves them as null
          // (a blank service is saved as "Not specified").
          clientType: form.clientType || undefined,
          transactionDate: form.transactionDate || undefined,
          sex: form.sex || undefined,
          age: form.age ? Number(form.age) : undefined,
          region: form.region || undefined,
          service: form.service || undefined,
          clientName: form.clientName.trim() || undefined,
          contactNo: form.contactNo.trim() || undefined,
          email: form.email.trim() || undefined,
          cc1: form.cc1 ?? undefined, cc2: form.cc2 ?? undefined, cc3: form.cc3 ?? undefined,
          ...Object.fromEntries(SQD_KEYS.map((k) => [k, form[k] ?? undefined])),
          comments: form.comments.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message ?? json?.message ?? t.errGeneric);
      }
      const controlNo: string | null = json?.data?.control_no ?? null;
      setSaved(controlNo);
      setHasSaved(true);
      setForm(blankForm());
      scrollAfterViewChange.current = true;
      setView("edit");
      setFieldError(null);
      bumpCsmData(); // Dashboard stats, ranking, logs and years refetch
      onSaved(controlNo);
      // Focus the first field for the next paper form.
      requestAnimationFrame(() => fieldRefs.current.clientType?.querySelector<HTMLElement>("button")?.focus());
    } catch (e) {
      setServerError(e instanceof Error ? e.message : t.errGeneric);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const err = (f: string) => (fieldError?.field === f ? fieldError.message : undefined);
  const ErrText = ({ f }: { f: string }) =>
    err(f) ? <p className="mt-1.5 text-[12px] text-red-600">{err(f)}</p> : null;

  /* ---------- Review ---------- */
  if (view === "review") {
    const L = t.reviewLabels;
    // null = left blank on the form.
    const answers: [string, string | null][] = [
      [L.clientType, form.clientType ? t.clientTypes[form.clientType as ClientType] : null],
      [L.date, form.transactionDate || null],
      [L.sex, form.sex ? t.sexOptions[form.sex as Sex] : null],
      [L.age, form.age || null],
      [L.region, form.region || null],
      [L.service, form.service || null],
      [L.cc1, form.cc1 ? t.cc1Options[form.cc1 - 1] : null],
      [L.cc2, form.cc2 ? t.cc2Options[form.cc2 - 1] : null],
      [L.cc3, form.cc3 ? t.cc3Options[form.cc3 - 1] : null],
      // The stored value is the English phrase; show it in the selected language.
      ...SQD_KEYS.map((k, i): [string, string | null] => {
        const idx = form[k] ? SQD_CANONICAL.indexOf(form[k] as (typeof SQD_CANONICAL)[number]) : -1;
        return [`SQD${i}`, idx >= 0 ? t.sqdOptions[idx] : null];
      }),
    ];
    const blankCount = answers.filter(([, v]) => v === null).length;
    // Contact details and comments are often blank, so they are not part of the blank count.
    const extras: [string, string][] = [
      [L.name, form.clientName.trim() || "—"],
      [L.contact, form.contactNo.trim() || "—"],
      [L.email, form.email.trim() || "—"],
      [L.comments, form.comments.trim() || "—"],
    ];
    return (
      <div ref={topRef} className="space-y-4">
        {!external && <LangToggle lang={lang} onChange={setLang} label={t.languageLabel} />}
        <Section title={t.reviewTitle}>
          <p className="text-[12.5px] text-amber-700">{t.reviewWarning}</p>
          {blankCount > 0 && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {t.reviewBlankCount(blankCount)}
            </p>
          )}
          <dl className="divide-y divide-slate-100 text-sm">
            {[...answers, ...extras].map(([k, v]) => (
              <div key={k} className="grid grid-cols-3 gap-3 py-2">
                <dt className="text-slate-500">{k}</dt>
                {v !== null ? (
                  <dd className="col-span-2 break-words text-slate-900">{v}</dd>
                ) : (
                  <dd className="col-span-2 break-words font-medium text-amber-700">
                    {k === L.date ? t.reviewDateBlank(todayManila())
                      : k === L.service ? t.serviceNotSpecified : t.reviewBlank}
                  </dd>
                )}
              </div>
            ))}
          </dl>
          {serverError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {serverError}
            </div>
          )}
          <div className="flex items-center justify-center gap-3">
            <button type="button" onClick={() => setView("edit")} disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40">
              <ArrowLeft className="h-3.5 w-3.5" /> {t.reviewBack}
            </button>
            <button type="button" onClick={submit} disabled={submitting} aria-busy={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
              {submitting
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t.reviewSaving}</>
                : <><Send className="h-3.5 w-3.5" /> {t.reviewConfirm}</>}
            </button>
          </div>
        </Section>
      </div>
    );
  }

  /* ---------- Form ---------- */
  return (
    <div ref={topRef} className="space-y-4">
      {!external && <LangToggle lang={lang} onChange={setLang} label={t.languageLabel} />}

      {hasSaved && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t.savedLabel}{saved ? <> — {t.controlNoLabel} <strong>{saved}</strong></> : null}. {t.savedReady}
          </span>
        </div>
      )}

      <p className="text-[12.5px] leading-relaxed text-slate-500">{t.blankNote}</p>

      <Section title={t.sectionRespondent}>
        <div ref={registerField("clientType")}>
          <p className="mb-1.5 text-[13px] font-medium text-gray-700">{t.clientTypeLabel}</p>
          <div className="grid grid-cols-3 gap-2">
            {(["citizen", "business", "government"] as ClientType[]).map((v) => (
              <button key={v} type="button" aria-pressed={form.clientType === v}
                onClick={() => setField("clientType", form.clientType === v ? "" : v)}
                className={choiceBtnClass(form.clientType === v) + " text-center font-medium"}>
                {t.clientTypes[v]}
              </button>
            ))}
          </div>
          <ErrText f="clientType" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div ref={registerField("transactionDate")}>
            <label className="mb-1.5 block text-[13px] font-medium text-gray-700">{t.dateLabel}</label>
            <input type="date" value={form.transactionDate} max={todayManila()}
              onChange={(e) => setField("transactionDate", e.target.value)} className={inputClass} />
            <p className="mt-1 text-[12px] text-gray-400">{t.dateBlankNote}</p>
            <ErrText f="transactionDate" />
          </div>
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-gray-700">{t.sexLabel}</p>
            <div className="grid grid-cols-2 gap-2">
              {(["male", "female"] as Sex[]).map((v) => (
                <button key={v} type="button" onClick={() => setField("sex", form.sex === v ? "" : v)}
                  className={choiceBtnClass(form.sex === v) + " text-center font-medium"}>
                  {t.sexOptions[v]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div ref={registerField("age")}>
            <label className="mb-1.5 block text-[13px] font-medium text-gray-700">{t.ageLabel}</label>
            <input type="number" min={1} max={129} value={form.age} placeholder={t.agePlaceholder}
              onChange={(e) => setField("age", e.target.value.replace(/\D/g, "").slice(0, 3))} className={inputClass} />
            <ErrText f="age" />
          </div>
          <div ref={registerField("region")}>
            <label className="mb-1.5 block text-[13px] font-medium text-gray-700">{t.regionLabel}</label>
            <select value={form.region} disabled={loadingRegions} onChange={(e) => setField("region", e.target.value)} className={inputClass}>
              <option value="">{loadingRegions ? t.regionLoading : t.regionPlaceholder}</option>
              {regions.map((r) => <option key={r.code} value={r.name}>{r.name}</option>)}
            </select>
            {regionError && <p className="mt-1 text-[12px] text-red-600">{t.errRegionsLoad}</p>}
            <ErrText f="region" />
          </div>
        </div>

        <div ref={registerField("service")}>
          <label className="mb-1.5 block text-[13px] font-medium text-gray-700">{t.serviceLabel}</label>
          <select value={form.service} disabled={services.length === 0} onChange={(e) => setField("service", e.target.value)} className={inputClass}>
            <option value="">{services.length === 0 ? t.serviceNoneMsg : t.serviceNotSpecified}</option>
            {services.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <ErrText f="service" />
        </div>
      </Section>

      <Section title={t.sectionCc}>
        <p className="text-[12.5px] leading-relaxed text-gray-500">{t.ccIntro}</p>
        <RadioGroup title={t.cc1Title} fieldRef={registerField("cc1")} errorText={err("cc1")}
          options={t.cc1Options.map((label, i) => ({ value: i + 1, label }))} value={form.cc1} onChange={setCc1} />
        <RadioGroup title={t.cc2Title} disabled={cc1NotAware} helperText={cc1NotAware ? t.naNote : undefined}
          fieldRef={registerField("cc2")} errorText={err("cc2")}
          options={t.cc2Options.map((label, i) => ({ value: i + 1, label }))} value={form.cc2} onChange={(v) => setField("cc2", v)} />
        <RadioGroup title={t.cc3Title} disabled={cc1NotAware} helperText={cc1NotAware ? t.naNote : undefined}
          fieldRef={registerField("cc3")} errorText={err("cc3")}
          options={t.cc3Options.map((label, i) => ({ value: i + 1, label }))} value={form.cc3} onChange={(v) => setField("cc3", v)} />
      </Section>

      <Section title={t.sectionSqd}>
        <p className="text-[12.5px] leading-relaxed text-gray-500">{t.sqdIntro}</p>
        {SQD_KEYS.map((key, idx) => (
          <RadioGroup key={key} title={`SQD${idx}. ${t.sqdItems[idx]}`} compact
            fieldRef={registerField(key)} errorText={err(key)}
            options={orderSqdOptions(t.sqdOptions.map((label, i) => ({
              value: i, label, icon: SQD_ICONS[i].icon, iconTone: SQD_ICONS[i].tone,
            })))}
            value={form[key] ? SQD_CANONICAL.indexOf(form[key] as (typeof SQD_CANONICAL)[number]) : -1}
            onChange={(i) => setField(key, i === null ? null : SQD_CANONICAL[i])} />
        ))}
      </Section>

      <Section title={t.sectionComments}>
        <div ref={registerField("clientName")}>
          <label className="mb-1.5 block text-[13px] font-medium text-gray-700">
            {t.clientNameLabel}
          </label>
          <input type="text" maxLength={200} value={form.clientName} placeholder={t.clientNamePlaceholder}
            onChange={(e) => setField("clientName", e.target.value)} className={inputClass} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div ref={registerField("contactNo")}>
            <label className="mb-1.5 block text-[13px] font-medium text-gray-700">
              {t.contactNoLabel}
            </label>
            <input type="tel" inputMode="tel" maxLength={50} value={form.contactNo} placeholder={t.contactNoPlaceholder}
              onChange={(e) => setField("contactNo", sanitizeContactNo(e.target.value))} className={inputClass} />
            <ErrText f="contactNo" />
          </div>
          <div ref={registerField("email")}>
            <label className="mb-1.5 block text-[13px] font-medium text-gray-700">
              {t.emailLabel}
            </label>
            <input type="email" maxLength={254} value={form.email} placeholder={t.emailPlaceholder}
              onChange={(e) => setField("email", e.target.value)} className={inputClass} />
            <ErrText f="email" />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-gray-700">{t.commentsLabel}</label>
          <textarea rows={4} value={form.comments} placeholder={t.commentsPlaceholder}
            onChange={(e) => setField("comments", e.target.value.slice(0, 1000))} className={`${inputClass} resize-none`} />
          <p className="mt-1 text-[12px] text-gray-400">{form.comments.length}/1000</p>
        </div>
      </Section>

      <div ref={registerField("form")} className="flex flex-col items-center gap-2">
        {err("form") && <p role="alert" className="text-[12.5px] text-red-600">{err("form")}</p>}
        <button type="button" onClick={goReview}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-emerald-800">
          {t.reviewButton}
        </button>
      </div>
    </div>
  );
}