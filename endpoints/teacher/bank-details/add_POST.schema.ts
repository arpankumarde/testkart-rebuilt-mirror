import { z } from "zod";
import { isIndianState, GST_STATE_CODES } from "../../../helpers/indianLocationsData";
import superjson from "superjson";
import { type Selectable } from "kysely";
import { type TeacherBankDetails } from "../../../helpers/schema";

const MAX_BASE64_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024; // 20MB

export const schema = z.object({
  invoiceAddressLine1: z.string().trim().min(5,"Enter your building and street address").max(300),
  invoiceAddressLine2: z.string().trim().max(200),
  invoiceCity: z.string().trim().min(2,"Enter your city or district").max(100),
  invoicePinCode: z.string().trim().regex(/^[1-9]\d{5}$/,"Enter a valid 6-digit PIN code"),
  invoiceState: z.string().refine((value):boolean=>isIndianState(value),"Select your state"),
  invoiceGstRegistration: z.string().refine((v):boolean=>v==="registered"||v==="unregistered","Select your GST registration status"),
  invoiceGstin: z.string().trim().toUpperCase().max(15),
  invoiceEmail: z.string().trim().email("Enter a valid billing email").max(200).or(z.literal("")).optional().default(""),
  invoicePhone: z.string().trim().max(30).optional().default(""),
  bankAccountHolderName: z.string().trim().min(2, "Account holder legal name is required.").max(200),
  bankAccountNumber: z.string().refine(
    (value) => value.replace(/\s/g, "").length >= 5,
    "Valid account number is required."
  ),
  bankIfscCode: z
    .string()
    .regex(
      /^[A-Z]{4}0[A-Z0-9]{6}$/,
      "Invalid IFSC code format. It should be like SBIN0001234."
    ),
  bankName: z.string().min(2, "Bank name is required."),
  upiId: z
    .string()
    .regex(
      /^[\w.-]+@[\w.-]+$/,
      "Invalid UPI ID format. It should be like user@bank."
    )
    .optional()
    .or(z.literal("")),
  panNumber: z
    .string()
    .regex(
      /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
      "Invalid PAN format. It should be like ABCDE1234F."
    ),
  panCardImageBase64: z
    .string()
    .refine(
      (s) => {
        if (s.startsWith('https://')) return s.length <= MAX_IMAGE_SIZE_BYTES;
        if (s.startsWith('data:')) {
          const base64Data = s.split(',')[1] ?? '';
          const sizeInBytes = (base64Data.length * 3) / 4;
          return sizeInBytes <= MAX_BASE64_SIZE_BYTES;
        }
        return false;
      },
      `PAN card image must be a valid URL or a base64 string less than 5MB.`
    ),
}).superRefine((v,ctx)=>{
  if(v.invoiceGstRegistration==="registered"&&!v.invoiceGstin) ctx.addIssue({code:"custom",path:["invoiceGstin"],message:"GSTIN is mandatory for GST-registered businesses."});
  if(v.invoiceGstRegistration==="unregistered"&&v.invoiceGstin) ctx.addIssue({code:"custom",path:["invoiceGstin"],message:"Select GST-registered if you have a GSTIN."});
  if(v.invoiceGstin && (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(v.invoiceGstin) || v.invoiceGstin.slice(2,12)!==v.panNumber || (isIndianState(v.invoiceState)&&v.invoiceGstin.slice(0,2)!==GST_STATE_CODES[v.invoiceState]))) ctx.addIssue({code:"custom",path:["invoiceGstin"],message:"GSTIN must match your PAN and registered state."});
});

export type InputType = z.infer<typeof schema>;

// The invoice legal name is derived server-side from the single account-holder field.
export function toVerifiedBankSubmission(input: unknown) {
  const {invoiceGstRegistration, ...values} = schema.parse(input);
  const invoiceAddress=[values.invoiceAddressLine1,values.invoiceAddressLine2,`${values.invoiceCity}, ${values.invoiceState} - ${values.invoicePinCode}`,"INDIA"].filter(Boolean).join("\n");
  return {
    ...values,
    bankAccountNumber: values.bankAccountNumber.replace(/\s/g, ""),
    invoiceLegalName: values.bankAccountHolderName,
    invoiceAddress,
  };
}

export type OutputType = Selectable<TeacherBankDetails>;

export const postTeacherBankDetailsAdd = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/teacher/bank-details/add`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }

  return superjson.parse<OutputType>(await result.text());
};