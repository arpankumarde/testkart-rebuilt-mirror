import { db } from "../../helpers/db";
import { allAccounts } from "../../helpers/allAccounts";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { OutputType, BillingDetails } from "./billing-details_GET.schema";
import superjson from "superjson";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import {sql} from "kysely";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole, impersonatorAdminId } = await getServerUserSession(request);

    // Billing details are private and live on the account that "owns" the
    // invoice: for teachers that's the owner account (effectiveTeacherId),
    // for students/admins it's just their own account.
    const targetUserId = user.role === "teacher" ? effectiveTeacherId : user.id;

    const row = await db
      .selectFrom(allAccounts(db).as("users"))
      .select(["billingDetails"])
      .where("id", "=", targetUserId)
      .executeTakeFirst();

    if(user.role==="teacher" && teacherRole!=="manager" && !impersonatorAdminId && user.id===targetUserId){
      const info=await db.selectFrom("teachers as t")
        .leftJoin("teacherInvoiceProfiles as p","p.teacherId","t.id")
        .select(["p.lineOne","p.lineTwo","p.city","p.pinCode",
          "t.invoiceProfileRequired",
          sql<BillingDetails|null>`tk_verified_invoice_party(t.id)`.as("party"),
          sql<boolean>`exists(select 1 from teacher_bank_details b where b.teacher_id=t.id and b.verification_status='verified' and b.invoice_identity_verified_at is not null)`.as("bankApproved")])
        .where("t.id","=",targetUserId).executeTakeFirst();
      if(info?.party){
        const billingDetails:BillingDetails={...info.party,country:"India",...(!info.bankApproved?{lineOne:info.lineOne??"",lineTwo:info.lineTwo??"",city:info.city??"",pinCode:info.pinCode??""}:{})};
        return new Response(superjson.stringify({billingDetails,invoiceReady:true,bankApproved:info.bankApproved} satisfies OutputType));
      }
      return new Response(superjson.stringify({
        billingDetails:(row?.billingDetails as BillingDetails|null)??null,
        invoiceReady:false,invoiceProfileRequired:!!info?.invoiceProfileRequired
      } satisfies OutputType));
    }
    const output: OutputType = {
      billingDetails: (row?.billingDetails as BillingDetails | null) ?? null,
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error fetching billing details:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), {
        status: 401,
      });
    }
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}
