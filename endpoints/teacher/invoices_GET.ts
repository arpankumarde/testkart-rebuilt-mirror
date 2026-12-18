import { getServerUserSession } from "../../helpers/getServerUserSession";
import { listPendingCommission,listIssuedCommission } from "../../helpers/commissionInvoiceServer";
import { params,json,pdfResponse } from "../../helpers/commissionInvoiceApi";
import { commissionInvoicePdf } from "../../helpers/commissionInvoicePdf";
import type { CommissionInvoiceSnapshot } from "../../helpers/commissionInvoiceTypes";
import { generateSubscriptionInvoicePdf } from "../../helpers/generateSubscriptionInvoicePdf";
import { creatorSalesInvoicePdf,type CreatorInvoiceSnapshot } from "../../helpers/creatorSalesInvoicePdf";
import { db } from "../../helpers/db";
export async function handle(request:Request){
  try{
    const {user,effectiveTeacherId,teacherRole}=await getServerUserSession(request);
    if(user.role!=="teacher"||teacherRole==="manager")return json({error:"Only the teacher account owner can view invoices"},403);
    const p=params(request);
    if(p.view==="creator-pdf"){
      if(!p.id)return json({error:"Invoice ID required"},400);
      const row=await db.selectFrom("creatorSalesInvoices").select(["snapshot","invoiceNumber","orderId"]).where("id","=",String(p.id)).where("teacherId","=",effectiveTeacherId).executeTakeFirst();
      if(!row)return json({error:"Invoice not found"},404);
    const sale=await db.selectFrom("orders").select("paidAt").where("id","=",row.orderId).executeTakeFirst();
      return pdfResponse(await creatorSalesInvoicePdf([row.snapshot as unknown as CreatorInvoiceSnapshot],sale?.paidAt??null),row.invoiceNumber);
    }
    if(p.view==="creator-sales"){
    const rows=await db.selectFrom("creatorSalesInvoices as i").innerJoin("orders as o","o.id","i.orderId").select(["i.id","i.invoiceNumber","o.paidAt","i.grossPaise"]).where("i.teacherId","=",effectiveTeacherId).orderBy("o.paidAt","desc").orderBy("i.id","desc").limit(51).offset((p.page-1)*50).execute();
      return json({rows:[],hasMore:rows.length>50,subscriptions:rows.slice(0,50).map(r=>({id:Number(r.id),invoiceNumber:r.invoiceNumber,date:r.paidAt?new Date(r.paidAt).toISOString():"",amount:Number(r.grossPaise)/100,refunded:false}))});
    }
    if(p.view==="pdf"){
      if(!p.id)return json({error:"Invoice ID required"},400);
      const row=await db.selectFrom("platformCommissionInvoices").select(["snapshot","invoiceNumber"]).where("id","=",p.id).where("teacherId","=",effectiveTeacherId).executeTakeFirst();
      if(!row)return json({error:"Invoice not found"},404);
      return pdfResponse(await commissionInvoicePdf(row.snapshot as unknown as CommissionInvoiceSnapshot),row.invoiceNumber);
    }
    if(p.view==="subscription-pdf"){
      if(!p.id)return json({error:"Invoice ID required"},400);
      const row=await db.selectFrom("subscriptionTransactions").select("id").where("id","=",p.id).where("teacherId","=",effectiveTeacherId).where("status","=","completed").where("invoiceNumber","is not",null).executeTakeFirst();
      if(!row)return json({error:"Invoice not found"},404);
      const pdf=await generateSubscriptionInvoicePdf(row.id);
      return pdfResponse(pdf.pdfBuffer,pdf.invoiceNumber);
    }
    if(p.view==="subscriptions"){
      const rows=await db.selectFrom("subscriptionTransactions").select(["id","invoiceNumber","transactionDate","amount","status"]).where("teacherId","=",effectiveTeacherId).where("status","=","completed").where("invoiceNumber","is not",null).orderBy("transactionDate","desc").orderBy("id","desc").limit(51).offset((p.page-1)*50).execute();
      return json({rows:[],hasMore:rows.length>50,subscriptions:rows.slice(0,50).map(r=>({id:r.id,invoiceNumber:r.invoiceNumber!,date:r.transactionDate?new Date(r.transactionDate).toISOString():"",amount:Number(r.amount),refunded:false}))});
    }
    if(p.view==="pending")return json(await listPendingCommission((p.page-1)*50,50,effectiveTeacherId));
    if(p.view==="issued")return json(await listIssuedCommission((p.page-1)*50,50,effectiveTeacherId));
    return json({error:"Invalid invoice view"},400);
  }catch(e){console.error("Teacher invoices",e);return json({error:"Unable to load invoice records. Please try again."},400);}
}
