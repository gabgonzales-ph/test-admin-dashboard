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

// English only: Manual Entry has no language toggle.
export const t = {
  clientTypeLabel: "Client type",
  clientTypes: { citizen: "Citizen", business: "Business", government: "Government" } as Record<ClientType, string>,
  dateLabel: "Date of Response / Transaction",
  sexLabel: "Sex",
  sexOptions: { male: "Male", female: "Female" } as Record<Sex, string>,
  optionalTag: "(optional)",
  ageLabel: "Age",
  agePlaceholder: "e.g. 34",
  regionLabel: "Region of Residence",
  regionPlaceholder: "Select region",
  regionLoading: "Loading regions...",
  serviceLabel: "Service Availed",
  servicePlaceholder: "Select a service",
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
    "I feel the office was fair to everyone, or \u201Cwalang palakasan\u201D, during my transaction.",
    "I was treated courteously by the staff, and (if asked for help) the staff was helpful.",
    "I got what I needed from the government office, or (if denied) denial of request was sufficiently explained to me.",
  ],
  sqdOptions: ["Strongly Disagree", "Disagree", "Neither Agree nor Disagree", "Agree", "Strongly Agree", "Not Applicable"],
  clientNameLabel: "Name of Client",
  clientNamePlaceholder: "e.g. Juan Dela Cruz",
  contactNoLabel: "Contact No.",
  contactNoPlaceholder: "e.g. 0917 123 4567",
  emailLabel: "Email Address",
  emailPlaceholder: "e.g. name@example.com",
  errContactNo: "Enter a valid contact number (digits, spaces, + - ( ) only).",
  errEmail: "Enter a valid email address.",
  commentsLabel: "Suggestions on how we can further improve our services",
  commentsPlaceholder: "Comments written on the paper form...",
  errClientType: "Please select a client type.",
  errDate: "Please enter the transaction date.",
  errFutureDate: "The transaction date cannot be in the future.",
  errRegion: "Please select the region of residence.",
  errService: "Please select the service availed.",
  errAge: "Please enter a valid age.",
  errCc1: "Please answer CC1.",
  errCc2: "Please answer CC2.",
  errCc3: "Please answer CC3.",
  errSqd: "Please rate all service quality statements.",
  errGeneric: "Something went wrong. Please try again.",
};

// Stored values are always these English phrases (matches the DB CHECK constraint).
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