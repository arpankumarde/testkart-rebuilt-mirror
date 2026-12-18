import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './Dialog';
import {
  Form,
  FormControl,
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage,
  useForm,
} from './Form';
import { Input } from './Input';
import { Button } from './Button';
import { R2FileUploader } from './R2FileUploader';
import { BankIfscFields } from './BankIfscFields';
import {
  schema as bankDetailsSchema,
  type InputType as BankDetailsInput,
} from '../endpoints/teacher/bank-details/add_POST.schema';
import { useAddOrUpdateBankDetailsMutation } from '../helpers/useTeacherBankDetails';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { type Selectable } from 'kysely';
import { type TeacherBankDetails } from '../helpers/schema';
import { useUploadLimits } from '../helpers/useUploadLimits';
import { parseErrorMessage } from '../helpers/parseErrorMessage';
import type { BillingDetails } from "../endpoints/account/billing-details_GET.schema";
import { INDIAN_STATES } from "../helpers/indianLocationsData";
import styles from './BankDetailsDialog.module.css';

interface BankDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingDetails: Selectable<TeacherBankDetails> | null;
  legacyBillingDetails?: BillingDetails | null;
}

const VerificationStatusBadge: React.FC<{
  status: Selectable<TeacherBankDetails>['verificationStatus'];
}> = ({ status }) => {
  const statusConfig = {
    pending: {
      icon: <Clock size={14} />,
      text: 'Pending Verification',
      className: styles.statusPending,
    },
    verified: {
      icon: <CheckCircle size={14} />,
      text: 'Verified',
      className: styles.statusVerified,
    },
    rejected: {
      icon: <AlertCircle size={14} />,
      text: 'Rejected',
      className: styles.statusRejected,
    },
  };

  const config = statusConfig[status];

  return (
    <div className={`${styles.statusBadge} ${config.className}`}>
      {config.icon}
      <span>{config.text}</span>
    </div>
  );
};

export const BankDetailsDialog: React.FC<BankDetailsDialogProps> = ({
  open,
  onOpenChange,
  existingDetails,
  legacyBillingDetails,
}) => {
  const limits = useUploadLimits();
  const maxFileSizeMb = limits.kycDocumentMaxMb;

  const [panFileId, setPanFileId] = React.useState<string>('');

  const form = useForm({
    schema: bankDetailsSchema,
    defaultValues: {
      invoiceAddressLine1: '', invoiceAddressLine2: '', invoiceCity: '', invoicePinCode: '', invoiceGstRegistration: '', invoiceState: '', invoiceGstin: '', invoiceEmail: '', invoicePhone: '',
      bankAccountHolderName: '',
      bankAccountNumber: '',
      bankIfscCode: '',
      bankName: '',
      upiId: '',
      panNumber: '',
      panCardImageBase64: '',
    },
  });

  const { mutate, isPending } = useAddOrUpdateBankDetailsMutation();

  React.useEffect(() => {
    if (open && existingDetails) {
      form.setValues({
        invoiceAddressLine1: existingDetails.invoiceAddressLine1 ?? existingDetails.invoiceAddress ?? legacyBillingDetails?.lineOne ?? legacyBillingDetails?.address ?? '',
        invoiceAddressLine2: existingDetails.invoiceAddressLine2 ?? legacyBillingDetails?.lineTwo ?? '',
        invoiceCity: existingDetails.invoiceCity ?? legacyBillingDetails?.city ?? '',
        invoicePinCode: existingDetails.invoicePinCode ?? legacyBillingDetails?.pinCode ?? '',
        invoiceGstRegistration: (existingDetails.invoiceGstin ?? legacyBillingDetails?.gstin) ? 'registered' : '',
        invoiceState: existingDetails.invoiceState ?? legacyBillingDetails?.state ?? '',
        invoiceGstin: existingDetails.invoiceGstin ?? legacyBillingDetails?.gstin ?? '',
        invoiceEmail: existingDetails.invoiceEmail ?? legacyBillingDetails?.email ?? '',
        invoicePhone: existingDetails.invoicePhone ?? legacyBillingDetails?.phone ?? '',
        bankAccountHolderName: existingDetails.bankAccountHolderName,
        bankAccountNumber: existingDetails.bankAccountNumber.replace(/\s/g, ''),
        bankIfscCode: existingDetails.bankIfscCode,
        bankName: existingDetails.bankName,
        upiId: existingDetails.upiId || '',
        panNumber: existingDetails.panNumber,
        panCardImageBase64: existingDetails.panCardImageBase64,
      });
      setPanFileId('');
    } else if (open) {
      form.setValues({
        invoiceAddressLine1: legacyBillingDetails?.lineOne || legacyBillingDetails?.address || '',
        invoiceAddressLine2: legacyBillingDetails?.lineTwo || '',
        invoiceCity: legacyBillingDetails?.city || '',
        invoicePinCode: legacyBillingDetails?.pinCode || '',
        invoiceGstRegistration: legacyBillingDetails?.gstin ? 'registered' : legacyBillingDetails?.lineOne ? 'unregistered' : '',
        invoiceState: legacyBillingDetails?.state || '',
        invoiceGstin: legacyBillingDetails?.gstin || '',
        invoiceEmail: legacyBillingDetails?.email || '',
        invoicePhone: legacyBillingDetails?.phone || '',
        bankAccountHolderName: legacyBillingDetails?.name || '',
        bankAccountNumber: '',
        bankIfscCode: '',
        bankName: '',
        upiId: '',
        panNumber: '',
        panCardImageBase64: '',
      });
      setPanFileId('');
    }
  }, [open, existingDetails, legacyBillingDetails, form.setValues]);

  const onSubmit = (data: BankDetailsInput) => {
    toast.promise(
      new Promise((resolve, reject) => {
        mutate(data, {
          onSuccess: (response) => {
            form.setValues({
              invoiceAddressLine1: '', invoiceAddressLine2: '', invoiceCity: '', invoicePinCode: '', invoiceGstRegistration: '', invoiceState: '', invoiceGstin: '', invoiceEmail: '', invoicePhone: '',
              bankAccountHolderName: '',
              bankAccountNumber: '',
              bankIfscCode: '',
              bankName: '',
              upiId: '',
              panNumber: '',
              panCardImageBase64: '',
            });
            onOpenChange(false);
            resolve(response);
          },
          onError: (error) => {
            reject(error);
          },
        });
      }),
      {
        loading: 'Checking your PAN and bank account...',
        success: (response) =>
          (response as Selectable<TeacherBankDetails>).verificationStatus === 'verified'
            ? 'Your PAN and bank account are verified.'
            : 'Details saved. Our team will review them.',
        error: (err) => parseErrorMessage(err),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={styles.dialogContent}>
        <DialogHeader>
          <DialogTitle>
            {existingDetails ? 'Update bank and billing details' : 'Add bank and billing details'}
          </DialogTitle>
          <DialogDescription>
            Your PAN and bank account are checked automatically with Cashfree when submitted. Our team reviews your billing details. Updates are checked again.
          </DialogDescription>
        </DialogHeader>

        {existingDetails && (
          <div className={styles.statusContainer}>
            <span className={styles.statusLabel}>Current Status:</span>
            <VerificationStatusBadge
              status={existingDetails.verificationStatus}
            />
            {existingDetails.verificationStatus === 'rejected' &&
              existingDetails.rejectionReason && (
                <p className={styles.rejectionReason}>
                  <strong>Reason:</strong> {existingDetails.rejectionReason}
                </p>
              )}
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className={styles.form}
            id="bank-details-form"
          >
            <div className={styles.formGrid}>
              <FormItem name="bankAccountHolderName">
                <FormLabel>Account holder legal name (as on bank account and PAN)</FormLabel>
                <FormControl>
                  <Input
                    aria-required="true"
                    autoComplete="name"
                    placeholder="e.g. John Doe"
                    value={form.values.bankAccountHolderName}
                    onChange={(e) =>
                      form.setValues((prev) => ({
                        ...prev,
                        bankAccountHolderName: e.target.value,
                      }))
                    }
                  />
                </FormControl>
                <FormDescription>This name will also be used as your legal name on invoices.</FormDescription>
                <FormMessage />
              </FormItem>

              <FormItem name="bankAccountNumber">
                <FormLabel>Account number</FormLabel>
                <FormControl>
                  <Input
                    aria-required="true"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Enter your account number"
                    value={form.values.bankAccountNumber}
                    onChange={(e) =>
                      form.setValues((prev) => ({
                        ...prev,
                        bankAccountNumber: e.target.value.replace(/\s/g, ''),
                      }))
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>

              <BankIfscFields
                ifsc={form.values.bankIfscCode}
                bankName={form.values.bankName}
                onIfscChange={(bankIfscCode) =>
                  form.setValues((prev) => ({ ...prev, bankIfscCode }))
                }
                onBankNameChange={(bankName) =>
                  form.setValues((prev) => ({ ...prev, bankName }))
                }
              />

              <FormItem name="upiId">
                <FormLabel>UPI ID (optional)</FormLabel>
                <FormControl>
                  <Input
                    placeholder="e.g. yourname@upi"
                    value={form.values.upiId}
                    onChange={(e) =>
                      form.setValues((prev) => ({
                        ...prev,
                        upiId: e.target.value,
                      }))
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>

              <FormItem name="panNumber">
                <FormLabel>PAN number</FormLabel>
                <FormControl>
                  <Input
                    aria-required="true"
                    autoComplete="off"
                    placeholder="e.g. ABCDE1234F"
                    value={form.values.panNumber}
                    onChange={(e) =>
                      form.setValues((prev) => ({
                        ...prev,
                        // PANs are upper case; typing in lower case used to fail only on submit.
                        panNumber: e.target.value.toUpperCase().replace(/\s+/g, ''),
                      }))
                    }
                  />
                </FormControl>
                <FormDescription>
                  10-character code, e.g., AAAAA9999A
                </FormDescription>
                <FormMessage />
              </FormItem>
            </div>

            <h3>Billing and GST details</h3>
            <p>Use the legal name on your PAN and the registered address of your teaching business. After approval these details replace your confirmed invoice details for future invoices. PAN documents remain private.</p>
            <div className={styles.legalNamePreview}><span>Legal / recipient name (from account holder)</span><strong>{form.values.bankAccountHolderName.trim() || "Automatically filled from account holder name"}</strong></div>
            <FormItem name="invoiceAddressLine1"><FormLabel>Address line 1 (building &amp; street) *</FormLabel><FormControl><Input aria-required="true" autoComplete="address-line1" placeholder="Flat / shop / plot, building, road" value={form.values.invoiceAddressLine1} onChange={e=>form.setValues(p=>({...p,invoiceAddressLine1:e.target.value}))}/></FormControl><FormMessage/></FormItem>
            <FormItem name="invoiceAddressLine2"><FormLabel>Address line 2 (locality &amp; landmark)</FormLabel><FormControl><Input autoComplete="address-line2" placeholder="Sector, colony, neighborhood or landmark" value={form.values.invoiceAddressLine2} onChange={e=>form.setValues(p=>({...p,invoiceAddressLine2:e.target.value}))}/></FormControl><FormMessage/></FormItem>
            <div className={styles.formGrid}>
            <FormItem name="invoiceCity"><FormLabel>City / district *</FormLabel><FormControl><Input aria-required="true" autoComplete="address-level2" value={form.values.invoiceCity} onChange={e=>form.setValues(p=>({...p,invoiceCity:e.target.value}))}/></FormControl><FormMessage/></FormItem>
            <FormItem name="invoiceState"><FormLabel>State / union territory *</FormLabel><FormControl><select className={styles.stateSelect} aria-required="true" value={form.values.invoiceState} onChange={e=>form.setValues(p=>({...p,invoiceState:e.target.value}))}><option value="">Select state</option>{INDIAN_STATES.map(s=><option key={s} value={s}>{s}</option>)}</select></FormControl><FormMessage/></FormItem>
            <FormItem name="invoicePinCode"><FormLabel>PIN code *</FormLabel><FormControl><Input aria-required="true" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={form.values.invoicePinCode} onChange={e=>form.setValues(p=>({...p,invoicePinCode:e.target.value.replace(/\D/g,"")}))}/></FormControl><FormMessage/></FormItem>
            <div><label>Country</label><Input readOnly value="INDIA" aria-label="Country"/></div>
            </div>
            <FormItem name="invoiceGstRegistration"><FormLabel>GST registration status *</FormLabel><FormControl><select className={styles.stateSelect} value={form.values.invoiceGstRegistration} onChange={e=>form.setValues(p=>({...p,invoiceGstRegistration:e.target.value,invoiceGstin:e.target.value==="unregistered"?"":p.invoiceGstin}))}><option value="">Select registration status</option><option value="registered">GST registered</option><option value="unregistered">Not GST registered</option></select></FormControl><FormMessage/></FormItem>
            {form.values.invoiceGstRegistration==="registered"&&<FormItem name="invoiceGstin"><FormLabel>GSTIN *</FormLabel><FormControl><Input aria-required="true" maxLength={15} value={form.values.invoiceGstin} onChange={e=>form.setValues(p=>({...p,invoiceGstin:e.target.value.toUpperCase().replace(/\s/g,"")}))}/></FormControl><FormDescription>15-character GSTIN matching your PAN and registered state.</FormDescription><FormMessage/></FormItem>}
            <div className={styles.formGrid}>
              <FormItem name="invoiceEmail"><FormLabel>Billing email (optional)</FormLabel><FormControl><Input type="email" value={form.values.invoiceEmail} onChange={e=>form.setValues(p=>({...p,invoiceEmail:e.target.value}))}/></FormControl><FormMessage/></FormItem>
              <FormItem name="invoicePhone"><FormLabel>Billing phone (optional)</FormLabel><FormControl><Input type="tel" value={form.values.invoicePhone} onChange={e=>form.setValues(p=>({...p,invoicePhone:e.target.value}))}/></FormControl><FormMessage/></FormItem>
            </div>
            <FormItem name="panCardImageBase64">
              <FormLabel>Photo of your PAN card</FormLabel>
              <FormControl>
                <R2FileUploader
                  folder="kyc/teachers"
                  acceptedTypes="image/png, image/jpeg, image/webp"
                  maxSizeInMB={maxFileSizeMb}
                  label="Upload PAN Card Image"
                  aspectRatio="3 / 2"
                  currentImageUrl={
                    form.values.panCardImageBase64 && form.values.panCardImageBase64.startsWith('https://')
                      ? form.values.panCardImageBase64
                      : undefined
                  }
                  currentFileId={panFileId || undefined}
                  onSuccess={(result) => {
                    form.setValues((prev) => ({
                      ...prev,
                      panCardImageBase64: result.url,
                    }));
                    setPanFileId(result.fileId);
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </form>
        </Form>
        <DialogFooter>
          <p className={styles.securityNote}>
            Your data is encrypted and stored securely.
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="bank-details-form"
            disabled={isPending}
          >
            {isPending ? 'Checking...' : 'Verify and save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};