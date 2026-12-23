

import { Angry, Ban, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import type { ClientType, FormState, Sex } from "./types";

// The date starts blank on purpose: it must be typed from the paper form.
export const blankForm = (): FormState => ({
  clientType: "",
  transactionDate: "",
  sex: "",
  age: "",
  region: "",
  service: "",
  cc1: null, cc2: null, cc3: null,
  sqd0: null, sqd1: null, sqd2: null, sqd3: null, sqd4: null,
  sqd5: null, sqd6: null, sqd7: null, sqd8: null,
  clientName: "", contactNo: "", email: "",
  comments: "",
});

export function extractArray<T>(json: unknown): T[] {
  if (Array.isArray(json)) return json as T[];
  if (json && typeof json === "object" && Array.isArray((json as any).data)) {
    return (json as any).data as T[];
  }
  return [];
}

export const CC2_NA_VALUE = 5;
export const CC3_NA_VALUE = 4;

/* ------------------------------------------------------------------ */
/* Display language. This only changes what the encoder SEES.          */
/* Stored values are language-independent (see SQD_CANONICAL below,    */
/* numeric CC codes, and the clientType / sex keys).                   */
/* ------------------------------------------------------------------ */
export type Lang = "en" | "tl";
export const LANG_LABELS: Record<Lang, string> = { en: "English", tl: "Tagalog" };

const en = {
  languageLabel: "",
  blankNote:
    "No field is required. If the client left an item blank on the paper form, leave it blank here. Click a selected answer again to clear it.",
  sectionRespondent: "1. Respondent information",
  sectionCc: "2. Citizen's Charter",
  sectionSqd: "3. Service quality",
  sectionComments: "4. Comments",

  clientTypeLabel: "Client type",
  clientTypes: { citizen: "Citizen", business: "Business", government: "Government" } as Record<ClientType, string>,
  dateLabel: "Date of Response / Transaction",
  dateBlankNote: "If left blank, the date of encoding is used.",
  sexLabel: "Sex",
  sexOptions: { male: "Male", female: "Female" } as Record<Sex, string>,
  ageLabel: "Age",
  agePlaceholder: "e.g. 34",
  regionLabel: "Region of Residence",
  regionPlaceholder: "Select region",
  regionLoading: "Loading regions...",
  serviceLabel: "Service Availed",
  // Default choice. The server stores this same text (NO_SERVICE_LABEL) in both languages.
  serviceNotSpecified: "Not specified",
  serviceNoneMsg: "No services listed for this office",
  ccIntro:
    "Please select the answer that corresponds to the client's experience with this office's Citizen's Charter (CC), an official document reflecting the office's services, requirements, fees, and processing times.",
  cc1Title: "CC1. Which of the following best describes your awareness of a CC?",
  cc1Options: [
    "I know what a CC is and I saw this office's CC.",
    "I know what a CC is but I did NOT see this office's CC.",
    "I learned of the CC only when I saw this office's CC.",
    "I do not know what a CC is and I did not see one in this office.",
  ],
  cc2Title: "CC2. If aware of CC, would you say that the CC of this office was...?",
  cc2Options: ["Easy to see", "Somewhat easy to see", "Difficult to see", "Not visible at all", "Not Applicable"],
  cc3Title: "CC3. If aware of CC, how much did the CC help you in your transaction?",
  cc3Options: ["Helped very much", "Somewhat helped", "Did not help", "Not Applicable"],
  naNote: "Not applicable. Marked automatically.",
  sqdIntro: "For SQD0–8, please select the rating that best corresponds to the client's answer.",
  sqdItems: [
    "I am satisfied with the service that I availed.",
    "I spent a reasonable amount of time for my transaction.",
    "The office followed the transaction's requirements and steps based on the information provided.",
    "The steps (including payment) I needed to do for my transaction were easy and simple.",
    "I easily found information about my transaction from the office or its website.",
    "I paid a reasonable amount of fees for my transaction. (If service was free, mark the 'N/A' column)",
    "I feel the office was fair to everyone, or “walang palakasan”, during my transaction.",
    "I was treated courteously by the staff, and (if asked for help) the staff was helpful.",
    "I got what I needed from the government office, or (if denied) denial of request was sufficiently explained to me.",
  ],
  // Index order matches SQD_CANONICAL.
  sqdOptions: ["Strongly Disagree", "Disagree", "Neither Agree nor Disagree", "Agree", "Strongly Agree", "Not Applicable"],
  clientNameLabel: "Name of Client",
  clientNamePlaceholder: "e.g. Juan Dela Cruz",
  contactNoLabel: "Contact No.",
  contactNoPlaceholder: "e.g. 0917 123 4567",
  emailLabel: "Email Address",
  emailPlaceholder: "e.g. name@example.com",
  commentsLabel: "Suggestions on how we can further improve our services",
  commentsPlaceholder: "Comments written on the paper form...",

  savedLabel: "Saved",
  controlNoLabel: "control no.",
  savedReady: "The form is ready for the next paper form.",

  reviewButton: "Review",
  reviewTitle: "Review before submitting",
  reviewWarning:
    "Entries can't be edited or deleted after submission. Check every answer against the paper form.",
  reviewBlank: "Not answered",
  reviewBlankCount: (n: number) =>
    `${n} ${n === 1 ? "item is" : "items are"} blank. Check that ${n === 1 ? "it is" : "they are"} also blank on the paper form.`,
  reviewDateBlank: (date: string) => `Blank. Will be filed under ${date} (date of encoding).`,
  reviewBack: "Back to edit",
  reviewSaving: "Saving...",
  reviewConfirm: "Confirm and Submit",
  reviewLabels: {
    clientType: "Client type",
    date: "Transaction date",
    sex: "Sex",
    age: "Age",
    region: "Region",
    service: "Service",
    cc1: "CC1",
    cc2: "CC2",
    cc3: "CC3",
    name: "Name of client",
    contact: "Contact no.",
    email: "Email",
    comments: "Comments",
  },

  errContactNo: "Enter a valid contact number (digits, spaces, + - ( ) only).",
  errEmail: "Enter a valid email address.",
  errEmptyForm: "The form is empty. Enter at least one answer besides the date.",
  errFutureDate: "The transaction date cannot be in the future.",
  errAge: "Please enter a valid age.",
  errRegionsLoad: "Couldn't load regions. Please refresh the page.",
  errGeneric: "Something went wrong. Please try again.",
};

export type Content = typeof en;

const tl: Content = {
  languageLabel: "",
  blankNote:
    "Walang field na kailangang punan. Kung iniwang blangko ng kliyente ang isang item sa papel na form, iwan din itong blangko rito. I-click muli ang napiling sagot para alisin ito.",
  sectionRespondent: "1. Impormasyon ng Respondent",
  sectionCc: "2. Citizen's Charter",
  sectionSqd: "3. Kalidad ng Serbisyo",
  sectionComments: "4. Mga Komento",

  clientTypeLabel: "Uri ng Kliyente",
  clientTypes: { citizen: "Mamamayan", business: "Negosyo", government: "Gobyerno (Empleyado o Ahensya)" },
  dateLabel: "Petsa",
  dateBlankNote: "Kung iiwang blangko, ang petsa ng pag-encode ang gagamitin.",
  sexLabel: "Kasarian",
  sexOptions: { male: "Lalaki", female: "Babae" },
  ageLabel: "Edad",
  agePlaceholder: "hal. 34",
  regionLabel: "Rehiyon",
  regionPlaceholder: "Pumili ng rehiyon",
  regionLoading: "Nilo-load ang mga rehiyon...",
  serviceLabel: "Uri ng transaksyon o serbisyo",
  serviceNotSpecified: "Not specified",
  serviceNoneMsg: "Walang nakalistang serbisyo para sa opisinang ito",
  ccIntro:
    "Pumili ng sagot na tumutugma sa karanasan ng kliyente sa Citizen's Charter (CC) ng napuntahang opisina, isang opisyal na dokumentong naglalaman ng mga serbisyo, kinakailangan, bayarin, at oras ng pagproseso ng opisina.",
  cc1Title: "CC1. Alin sa mga sumusunod ang naglalarawan sa iyong kaalaman sa CC?",
  cc1Options: [
    "Alam ko ang CC at nakita ko ito sa napuntahang opisina.",
    "Alam ko ang CC pero hindi ko ito nakita sa napuntahang opisina.",
    "Nalaman ko ang CC nang makita ko ito sa napuntahang opisina.",
    "Hindi ko alam kung ano ang CC at wala akong nakita sa napuntahang opisina. (Lagyan ng tsek ang ‘N/A’ sa CC2 at CC3 kapag ito ang iyong sagot.)",
  ],
  cc2Title:
    "CC2. Kung alam ang CC (Nag-tsek sa opsyon 1–3 sa CC1), masasabi mo ba na ang CC ng napuntahang opisina ay:",
  cc2Options: ["Madaling makita", "Medyo madaling makita", "Mahirap makita", "Hindi makita", "N/A"],
  cc3Title:
    "CC3. Kung alam ang CC (nag-tsek sa opsyon 1–3 sa CC1), gaano nakatulong ang CC sa transaksyon mo?",
  cc3Options: ["Sobrang nakatulong", "Nakatulong naman", "Hindi nakatulong", "N/A"],
  naNote: "Hindi naaangkop. Awtomatikong namarkahan.",
  sqdIntro: "Panuto sa SQD: Lagyan ng tsek (✓) ang naaangkop na sagot sa bawat pahayag.",
  sqdItems: [
    "Nasiyahan ako sa serbisyo na aking natanggap sa napuntahan na tanggapan.",
    "Makatwiran ang oras na aking ginugol para sa pagproseso ng aking transaksyon.",
    "Ang opisina ay sumusunod sa mga kinakailangang dokumento at mga hakbang batay sa impormasyong ibinigay.",
    "Ang mga hakbang sa pagproseso, kasama na ang pagbayad, ay madali at simple lamang.",
    "Mabilis at madali akong nakahanap ng impormasyon tungkol sa aking transaksyon mula sa opisina o sa website nito.",
    "Nagbayad ako ng makatwirang halaga para sa aking transaksyon. (Kung ang serbisyo ay ibinigay nang libre, maglagay ng tsek sa hanay ng N/A.)",
    "Pakiramdam ko ay patas ang opisina sa lahat, o “walang palakasan,” sa aking transaksyon.",
    "Magalang akong trinato ng mga tauhan, at (kung sakali ako ay humingi ng tulong) alam ko na sila ay handang tumulong sa akin.",
    "Nakuha ko ang kinakailangan ko mula sa tanggapan ng gobyerno, kung tinanggihan man, ito ay sapat na ipinaliwanag sa akin.",
  ],
  // Same index order as SQD_CANONICAL.
  sqdOptions: [
    "Lubos na hindi sumasang-ayon",
    "Hindi sumasang-ayon",
    "Walang kinikilingan",
    "Sumasang-ayon",
    "Labis na sumasang-ayon",
    "N/A (Not Applicable)",
  ],
  clientNameLabel: "Pangalan ng kliyente",
  clientNamePlaceholder: "hal. Juan Dela Cruz",
  contactNoLabel: "Numero ng telepono",
  contactNoPlaceholder: "hal. 0917 123 4567",
  emailLabel: "Email address",
  emailPlaceholder: "hal. name@example.com",
  commentsLabel: "Mga Suhestiyon kung paano pa mapapabuti ang aming mga serbisyo",
  commentsPlaceholder: "Mga komentong isinulat sa papel na form...",

  savedLabel: "Nai-save",
  controlNoLabel: "control no.",
  savedReady: "Handa na ang form para sa susunod na papel na form.",

  reviewButton: "Suriin",
  reviewTitle: "Suriin bago isumite",
  reviewWarning:
    "Hindi na maaaring i-edit o burahin ang mga entry pagkatapos isumite. Suriing mabuti ang bawat sagot laban sa papel na form.",
  reviewBlank: "Walang sagot",
  reviewBlankCount: (n: number) =>
    `${n} item ang blangko. Tiyaking blangko rin ${n === 1 ? "ito" : "ang mga ito"} sa papel na form.`,
  reviewDateBlank: (date: string) => `Blangko. Itatala sa ${date} (petsa ng pag-encode).`,
  reviewBack: "Bumalik sa pag-edit",
  reviewSaving: "Sine-save...",
  reviewConfirm: "Kumpirmahin at Isumite",
  reviewLabels: {
    clientType: "Uri ng Kliyente",
    date: "Petsa",
    sex: "Kasarian",
    age: "Edad",
    region: "Rehiyon",
    service: "Serbisyo",
    cc1: "CC1",
    cc2: "CC2",
    cc3: "CC3",
    name: "Pangalan ng kliyente",
    contact: "Numero ng telepono",
    email: "Email",
    comments: "Mga Suhestiyon",
  },

  errContactNo: "Maglagay ng wastong numero ng telepono (mga numero, espasyo, at + - ( ) lamang).",
  errEmail: "Maglagay ng wastong email address.",
  errEmptyForm: "Walang laman ang form. Maglagay ng kahit isang sagot bukod sa petsa.",
  errFutureDate: "Hindi maaaring nasa hinaharap ang petsa ng transaksyon.",
  errAge: "Maglagay ng wastong edad.",
  errRegionsLoad: "Hindi ma-load ang mga rehiyon. Paki-refresh ang pahina.",
  errGeneric: "Nagkaproblema. Pakisubukang muli.",
};

export const CONTENT: Record<Lang, Content> = { en, tl };

// Kept for any file that still imports the English-only `t`.
export const t = CONTENT.en;

// Stored values are always these English phrases (matches the DB CHECK constraint),
// whatever language is displayed.
export const SQD_CANONICAL = [
  "Strongly Disagree",
  "Disagree",
  "Neither Agree nor Disagree",
  "Agree",
  "Strongly Agree",
  "Not Applicable",
] as const;

// Display order: Strongly Agree -> Strongly Disagree, "Not Applicable" last.
// Each option keeps its original value, so stored answers are unchanged.
export const orderSqdOptions = <T,>(options: T[]): T[] => [
  ...options.slice(0, 5).reverse(),
  ...options.slice(5),
];

export const SQD_ICONS: { icon: LucideIcon; tone: string }[] = [
  { icon: Angry, tone: "text-red-500" },
  { icon: Frown, tone: "text-orange-500" },
  { icon: Meh,   tone: "text-amber-500" },
  { icon: Smile, tone: "text-lime-600" },
  { icon: Laugh, tone: "text-emerald-600" },
  { icon: Ban,   tone: "text-gray-500" },
];

export const inputClass =
  "w-full rounded-lg border border-gray-200 px-3.5 py-2.5 text-[14px] text-gray-900 placeholder:text-gray-400 outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed";

export const choiceBtnClass = (selected: boolean, disabled?: boolean) =>
  `text-left rounded-sm border px-3 py-4 text-[12.5px] leading-snug transition-all duration-150 ease-out disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none ${
    selected
      ? "border-emerald-600 bg-emerald-50 text-emerald-800 font-medium shadow-sm"
      : "border-gray-200 text-gray-600 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800 hover:-translate-y-0.5 hover:shadow-sm"
  } ${disabled ? "opacity-50" : ""}`;