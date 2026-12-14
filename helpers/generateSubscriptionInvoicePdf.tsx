import { db } from "./db";
import PdfPrinter from "pdfmake";
import type { TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
import { getRobotoFonts } from "./robotoPdfFonts";
import { buildBilledToStack, buildInvoiceMetaBox, getInvoiceLogoDataUri, getInvoiceSupplier } from "./invoicePdfShared";
import type { BillingDetails } from "../endpoints/account/billing-details_GET.schema";
import { GST_STATE_CODES,isIndianState } from "./indianLocationsData";
import { splitInclusiveCommission } from "./commissionInvoiceMath";

export class InvoiceNotEligibleError extends Error {}

const formatDate = (date: Date | null): string => {
  if (!date) return "";
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatCurrency = (amount: number): string => `Rs. ${amount.toFixed(2)}`;

export type SubscriptionInvoiceResult = {
  pdfBuffer: Buffer;
  invoiceNumber: string;
  teacherName: string;
  teacherEmail: string | null;
};

/**
 * Builds the tax invoice PDF for a teacher's subscription payment. Mirrors
 * generateSalesInvoicePdf.tsx's design/layout, but billed to the teacher,
 * with SAC 998314 and its own "S-YY-MM-NNNNN" invoice number series.
 *
 * Renders existing invoices only; recovery is admin-initiated.
 */
export async function generateSubscriptionInvoicePdf(
  transactionId: number,
  options?: { skipQueueProcessing?: boolean }
): Promise<SubscriptionInvoiceResult> {
  const txn = await db
    .selectFrom("subscriptionTransactions")
    .innerJoin("teachers", "teachers.id", "subscriptionTransactions.teacherId")
    .innerJoin("subscriptionPlans", "subscriptionPlans.id", "subscriptionTransactions.planId")
    .where("subscriptionTransactions.id", "=", transactionId)
    .select([
      "subscriptionTransactions.id",
      "subscriptionTransactions.createdAt",
      "subscriptionTransactions.amount",
      "subscriptionTransactions.status",
      "subscriptionTransactions.paymentMethod",
      "subscriptionTransactions.transactionId as paymentTransactionId",
      "subscriptionTransactions.invoiceNumber",
      "subscriptionTransactions.invoiceRecipientSnapshot",
      "subscriptionPlans.name as planName",
      "subscriptionPlans.durationDays",
      "teachers.displayName as teacherName",
      "teachers.email as teacherEmail",
      "teachers.mobileNumber as teacherPhone",
      "teachers.academyName",
      "teachers.billingDetails as teacherBillingDetails",
    ])
    .executeTakeFirst();

  if (!txn) {
    throw new InvoiceNotEligibleError("Subscription transaction not found");
  }
  if (txn.status !== "completed") {
    throw new InvoiceNotEligibleError("Invoice can only be generated for completed transactions");
  }
  if (!txn.invoiceNumber) {
    throw new InvoiceNotEligibleError(
      "No invoice has been issued for this transaction. Check that it is paid and your billing identity is verified, or contact support."
    );
  }

  const amount = parseFloat(txn.amount as unknown as string);

  const recipientSnapshot=txn.invoiceRecipientSnapshot as (BillingDetails & {issuedAt?:string}) | null;
  const invoiceDate=recipientSnapshot?.issuedAt?new Date(recipientSnapshot.issuedAt):txn.createdAt;
  const { companyName, companyAddress, companyGstin, companyEmail } = getInvoiceSupplier(invoiceDate);
  const hsnSacCode = "998314";

  const invoiceNumber = txn.invoiceNumber;
  const description = `Subscription - ${txn.planName}${txn.durationDays ? ` (${txn.durationDays} days)` : ""}`;

  const billingDetails = recipientSnapshot ?? (txn.teacherBillingDetails as BillingDetails | null) ?? null;
  // Preserve legacy tax presentation; new numbered invoices use verified place of supply.
  const intraState=!!txn.invoiceRecipientSnapshot && isIndianState(billingDetails?.state) && GST_STATE_CODES[billingDetails.state]===companyGstin.slice(0,2);
  const split=splitInclusiveCommission(Math.round(amount*100),intraState);
  const taxableValue=split.taxablePaise/100;
  const igstTotal=split.igstPaise/100;
  const logoDataUri = await getInvoiceLogoDataUri();

  const tableBody: TableCell[][] = [
    [
      { text: description, margin: [5, 5, 5, 5] },
      { text: hsnSacCode, alignment: "center", margin: [5, 5, 5, 5] },
      { text: "1", alignment: "center", margin: [5, 5, 5, 5] },
      { text: formatCurrency(taxableValue), alignment: "right", margin: [5, 5, 5, 5] },
      { text: formatCurrency(taxableValue), alignment: "right", margin: [5, 5, 5, 5] },
    ],
  ];

  const contentArray: any[] = [
    {
      columns: [
        {
          width: "*",
          stack: [
            ...(logoDataUri ? [{ image: logoDataUri, fit: [150, 50] as [number, number], margin: [0, 0, 0, 8] }] : []),
            { text: companyName, fontSize: 20, bold: true, margin: [0, 0, 0, 4] },
            { text: companyAddress, fontSize: 9, color: "#666666" },
          ],
        },
        {
          width: "auto",
          text: "TAX INVOICE",
          fontSize: 28,
          bold: true,
          color: "#666666",
          alignment: "right",
          margin: [0, 0, 0, 0],
        },
      ],
      margin: [0, 0, 0, 10],
    },
    { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: "#CCCCCC" }], margin: [0, 0, 0, 20] },
    {
      columns: [
        {
          width: "*",
          stack: [
            { text: "FROM", bold: true, fontSize: 10, color: "#666666", margin: [0, 0, 0, 8] },
            { text: companyName, bold: true, margin: [0, 0, 0, 4] },
            { text: companyAddress, margin: [0, 0, 0, 4] },
            { text: `GSTIN: ${companyGstin}`, margin: [0, 0, 0, 4] },
            { text: `Email: ${companyEmail}`, margin: [0, 0, 0, 0] },
          ],
        },
        {
          width: "*",
          stack: buildBilledToStack({
            billingDetails,
            fallbackName: txn.academyName || txn.teacherName,
            fallbackEmail: txn.teacherEmail,
            fallbackPhone: txn.teacherPhone,
            // A state-only record (saved from the dashboard popup) has no name, so it still falls back.
            secondaryLine: !billingDetails?.name && txn.academyName ? txn.teacherName : null,
          }),
        },
      ],
      columnGap: 20,
      margin: [0, 0, 0, 20],
    },
    buildInvoiceMetaBox({
      invoiceNumber,
      invoiceDate: formatDate(invoiceDate),
      paymentReference: txn.paymentTransactionId,
    }),
    {
      table: {
        headerRows: 1,
        widths: ["*", "auto", "auto", "auto", "auto"],
        body: [
          [
            { text: "DESCRIPTION", bold: true, fontSize: 10, fillColor: "#E8E8E8", margin: [5, 8, 5, 8] },
            { text: "HSN/SAC", bold: true, fontSize: 10, fillColor: "#E8E8E8", alignment: "center", margin: [5, 8, 5, 8] },
            { text: "QTY", bold: true, fontSize: 10, fillColor: "#E8E8E8", alignment: "center", margin: [5, 8, 5, 8] },
            { text: "RATE", bold: true, fontSize: 10, fillColor: "#E8E8E8", alignment: "right", margin: [5, 8, 5, 8] },
            { text: "AMOUNT", bold: true, fontSize: 10, fillColor: "#E8E8E8", alignment: "right", margin: [5, 8, 5, 8] },
          ],
          ...tableBody,
        ],
      },
      layout: "lightHorizontalLines",
      margin: [0, 0, 0, 20],
    },
    {
      columns: [
        { width: "*", text: "" },
        {
          width: "auto",
          table: {
            widths: [120, 100],
            body: [
              [
                { text: "Taxable Value", margin: [5, 5, 5, 5], border: [false, false, false, false] },
                { text: formatCurrency(taxableValue), alignment: "right", margin: [5, 5, 5, 5], border: [false, false, false, false] },
              ],
              ...(intraState ? [
                [{ text: "CGST @ 9%", margin: [5,5,5,5] }, { text: formatCurrency(split.cgstPaise/100), alignment: "right", margin:[5,5,5,5] }],
                [{ text: "SGST @ 9%", margin: [5,5,5,5] }, { text: formatCurrency(split.sgstPaise/100), alignment: "right", margin:[5,5,5,5] }],
              ] : [
              [
                { text: "IGST @ 18%", margin: [5, 5, 5, 5], border: [false, false, false, false] },
                { text: formatCurrency(igstTotal), alignment: "right", margin: [5, 5, 5, 5], border: [false, false, false, false] },
              ],
              ]),
              [
                { text: "TOTAL AMOUNT", bold: true, fillColor: "#F5F5F5", margin: [8, 8, 8, 8], border: [false, false, false, false] },
                { text: formatCurrency(amount), alignment: "right", bold: true, fillColor: "#F5F5F5", margin: [8, 8, 8, 8], border: [false, false, false, false] },
              ],
            ],
          },
          layout: "noBorders",
        },
      ],
      margin: [0, 0, 0, 25],
    },
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack: [
                { text: "PAYMENT INFORMATION", bold: true, fontSize: 11, margin: [0, 0, 0, 10] },
                {
                  columns: [
                    { text: "Payment Method:", width: 120 },
                    { text: txn.paymentMethod || "N/A", width: "*" },
                  ],
                  margin: [0, 0, 0, 6],
                },
                {
                  columns: [
                    { text: "Payment Status:", width: 120 },
                    { text: "PAID", color: "#00A86B", bold: true, width: "*" },
                  ],
                },
              ],
              fillColor: "#F5F5F5",
              margin: [15, 15, 15, 15],
              border: [false, false, false, false],
            },
          ],
        ],
      },
      layout: "noBorders",
    },
  ];

  const docDefinition: TDocumentDefinitions = {
    pageMargins: [40, 40, 40, 40],
    content: contentArray,
    footer: function () {
      return {
        text: "This is a computer-generated invoice and does not require a signature.",
        alignment: "center",
        fontSize: 8,
        italics: true,
        color: "#999999",
        margin: [0, 0, 0, 20],
      };
    },
    defaultStyle: {
      fontSize: 10,
      font: "Roboto",
    },
  };

  const robotoFonts = await getRobotoFonts();
  const printer = new PdfPrinter({ Roboto: robotoFonts });
  const pdfDoc = printer.createPdfKitDocument(docDefinition);

  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    pdfDoc.on("data", (chunk) => chunks.push(chunk));
    pdfDoc.on("end", () => resolve());
    pdfDoc.on("error", (err) => reject(err));
    pdfDoc.end();
  });

  return {
    pdfBuffer: Buffer.concat(chunks),
    invoiceNumber,
    teacherName: txn.teacherName,
    teacherEmail: txn.teacherEmail,
  };
}
