export interface PsgcOption {
  code: string;
  name: string;
}

export type ClientType = "citizen" | "business" | "government";
export type Sex = "male" | "female";

export interface FormState {
  clientType: ClientType | "";
  transactionDate: string; // yyyy-mm-dd
  sex: Sex | "";
  age: string;
  region: string; // region NAME is what's stored, e.g. "Region IV-A"
  service: string;

  cc1: number | null;
  cc2: number | null;
  cc3: number | null;

  sqd0: string | null;
  sqd1: string | null;
  sqd2: string | null;
  sqd3: string | null;
  sqd4: string | null;
  sqd5: string | null;
  sqd6: string | null;
  sqd7: string | null;
  sqd8: string | null;

  clientName: string;
  contactNo: string;
  email: string;

  comments: string;
}

export interface FieldError {
  field: string;
  message: string;
}