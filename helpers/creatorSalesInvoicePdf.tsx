import PdfPrinter from "pdfmake";
import type {TDocumentDefinitions} from "pdfmake/interfaces";
import {getRobotoFonts} from "./robotoPdfFonts";
export type CreatorInvoiceParty={name:string;address:string;state:string|null;stateCode:string|null;gstin:string|null};
export type CreatorInvoiceLine={title:string;hsnSac?:string;rateBps:number;grossPaise:number;taxablePaise:number;cgstPaise:number;sgstPaise:number;igstPaise:number};
export type CreatorInvoiceSnapshot={documentType:"receipt"|"tax_invoice"|"bill_of_supply";invoiceNumber:string;orderId:number;teacherId:number;issuedAt:string;paymentReference:string|null;supplier:CreatorInvoiceParty;recipient:CreatorInvoiceParty;items:CreatorInvoiceLine[];grossPaise:number;taxablePaise:number;cgstPaise:number;sgstPaise:number;igstPaise:number};
const money=(p:number)=>"Rs. "+(p/100).toFixed(2);
const fmt=(v:string)=>new Date(v).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric"});
const party=(p:CreatorInvoiceParty)=>[p.name,p.address,p.state&&`${p.state} (${p.stateCode||""})`,p.gstin&&`GSTIN: ${p.gstin}`].filter(Boolean).join("\n");
export async function creatorSalesInvoicePdf(docs:CreatorInvoiceSnapshot[]){
 if(!docs.length)throw new Error("No seller invoice is available.");
 const content:any[]=[];
 docs.forEach((d,index)=>{
  const title=d.documentType==="receipt"?"PAYMENT RECEIPT":d.documentType==="bill_of_supply"?"BILL OF SUPPLY":"TAX INVOICE";
  const taxable=d.documentType==="tax_invoice";
  content.push({text:title,style:"title",...(index?{pageBreak:"before"}:{}),margin:[0,0,0,10]},{text:d.supplier.name,fontSize:17,bold:true,margin:[0,0,0,8]},{columns:[{width:"*",stack:[{text:"SUPPLIER",bold:true},party(d.supplier)]},{width:"*",stack:[{text:"CUSTOMER",bold:true},party(d.recipient)]}],columnGap:20,margin:[0,0,0,18]},
   {text:`Document: ${d.invoiceNumber}   |   Date: ${fmt(d.issuedAt)}   |   Order: #${d.orderId}`,bold:true,margin:[0,0,0,10]},
   {table:{headerRows:1,widths:["*","auto","auto","auto"],body:[[{text:"Description",bold:true},{text:"HSN/SAC",bold:true},{text:"GST rate",bold:true},{text:"Paid amount",bold:true}],...d.items.map(i=>[i.title,i.hsnSac||"—",taxable?`${i.rateBps/100}%`:"—",{text:money(i.grossPaise),alignment:"right"}])]},layout:"lightHorizontalLines",margin:[0,0,0,15]},
   ...(taxable?[{text:`Taxable value: ${money(d.taxablePaise)}`,alignment:"right"},{text:`CGST: ${money(d.cgstPaise)}`,alignment:"right"},{text:`SGST: ${money(d.sgstPaise)}`,alignment:"right"},{text:`IGST: ${money(d.igstPaise)}`,alignment:"right"}]:[]),
   {text:`Total paid: ${money(d.grossPaise)}`,fontSize:15,bold:true,alignment:"right",margin:[0,8,0,18]},
   {text:`Payment status: Paid\nPayment reference: ${d.paymentReference||"Order #"+d.orderId}\nPayment collected through Testkart on behalf of the supplier.`,margin:[0,0,0,12]},
   {text:d.documentType==="receipt"?"The supplier is not registered for GST. No GST is charged on this receipt.":"Electronically generated on behalf of the supplier.",fontSize:9,color:"#555555"});
 });
 const definition:TDocumentDefinitions={pageMargins:[40,40,40,40],content,defaultStyle:{font:"Roboto",fontSize:10},styles:{title:{fontSize:22,bold:true,color:"#333333"}},footer:{text:"Generated through Testkart",alignment:"center",fontSize:8,color:"#777777",margin:[0,0,0,15]}};
 const printer=new PdfPrinter({Roboto:await getRobotoFonts()});
 const doc=printer.createPdfKitDocument(definition);const chunks:Buffer[]=[];
 await new Promise<void>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",resolve);doc.on("error",reject);doc.end();});
 return Buffer.concat(chunks);
}
