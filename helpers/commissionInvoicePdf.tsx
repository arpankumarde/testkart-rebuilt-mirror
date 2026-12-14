import PdfPrinter from "pdfmake";
import type { TDocumentDefinitions } from "pdfmake/interfaces";
import { getRobotoFonts } from "./robotoPdfFonts";
import { getInvoiceLogoDataUri, breakLongToken } from "./invoicePdfShared";
import type { CommissionInvoiceSnapshot as S } from "./commissionInvoiceTypes";
const money=(p:number)=>"Rs. "+(p/100).toFixed(2);
const date=(d:string)=>new Date(d).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"});
export async function commissionInvoicePdf(s:S){
  const fonts=await getRobotoFonts();
  const logo=await getInvoiceLogoDataUri();
  const printer=new PdfPrinter({Roboto:fonts});
  const rows:any[][]=[
    ["Platform facilitation, booking management and marketplace services","SAC "+s.sac,money(s.taxablePaise)],
    ["Taxable value","",money(s.taxablePaise)],
    ...(s.igstPaise>0?[["IGST @ 18%","",money(s.igstPaise)]]:[["CGST @ 9%","",money(s.cgstPaise)],["SGST @ 9%","",money(s.sgstPaise)]]),
    [{text:"TOTAL (GST inclusive)",bold:true},"",{text:money(s.commissionPaise),bold:true}],
  ];
  const doc:TDocumentDefinitions={pageSize:"A4",pageMargins:[40,40,40,40],defaultStyle:{font:"Roboto",fontSize:10},content:[
    {columns:[{stack:[...(logo?[{image:logo,fit:[120,40] as [number,number]}]:[]),{text:s.supplier.companyName,bold:true,fontSize:17},{text:s.supplier.companyAddress},{text:"GSTIN: "+s.supplier.companyGstin},{text:s.supplier.companyEmail}]},{stack:[{text:"TAX INVOICE",fontSize:22,bold:true},{text:"Platform commission"},{text:s.invoiceNumber,bold:true},{text:"Issued: "+date(s.issuedAt)}],alignment:"right"}],margin:[0,0,0,22]},
    {text:"BILL TO — CREATOR",bold:true,color:"#52645d",margin:[0,0,0,6]},
    {text:s.recipient.name,bold:true},{text:s.recipient.address},{text:"Place of supply: "+s.recipient.state+" ("+s.recipient.stateCode+")"},{text:s.recipient.gstin?"GSTIN: "+s.recipient.gstin:"GSTIN: Unregistered / not provided"},{text:"Creator account: "+s.teacherId,margin:[0,0,0,12]},
    {text:"Order #"+s.orderId+" · Sale date: "+date(s.soldAt)},{text:"Payment reference: "+breakLongToken(s.paymentReference||"Not recorded"),margin:[0,0,0,12]},
    {table:{headerRows:1,widths:["*","auto","auto"],body:[[{text:"Description",bold:true},{text:"Classification",bold:true},{text:"Amount",bold:true}],...rows]},layout:"lightHorizontalLines",margin:[0,0,0,18]},
    {text:"Settlement reference",bold:true},{text:"Sale value: "+money(s.grossPaise)},{text:"Commission adjusted against creator earnings: "+money(s.commissionPaise)},{text:"Creator share before other adjustments: "+money(s.grossPaise-s.commissionPaise),margin:[0,0,0,12]},
    {text:"Reverse charge: No"},{text:"The platform fee already includes GST. No additional deduction is made by this invoice.",margin:[0,0,0,12]},
    {text:"For "+s.supplier.companyName,bold:true},{text:"Issued electronically — retain this document for your records."}
  ]};
  const pdf=printer.createPdfKitDocument(doc);
  return new Promise<Buffer>((resolve,reject)=>{const chunks:Buffer[]=[];pdf.on("data",c=>chunks.push(Buffer.from(c)));pdf.on("end",()=>resolve(Buffer.concat(chunks)));pdf.on("error",reject);pdf.end();});
}
