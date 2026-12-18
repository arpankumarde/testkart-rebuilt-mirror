import { istStart } from "../../../helpers/istReporting";
import { db } from "../../../helpers/db";
import { describeDevice } from "../../../helpers/salesDevice";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { OutputType, ContactNote, SalesContactSort } from "./contacts_GET.schema";
import superjson from "superjson";
import { SalesStage, SalesContactSource } from "../../../helpers/schema";
import { sql } from "kysely";

// A pipeline row is either a signed-up teacher (joined from `teachers`) or a website
// lead captured before signup (source = 'demo_request', details on the row
// itself). Everything below reads through these so both kinds render the same.
const displayNameExpr = sql<string>`coalesce(case when teachers.display_name ~* '^user[_ #.-]*[0-9]+$' then nullif(trim(sales_contacts.lead_name),'') end,nullif(trim(teachers.display_name),''),sales_contacts.lead_name,'Website enquiry')`;
const emailExpr = sql<string | null>`coalesce(teachers.email, sales_contacts.lead_email)`;
const phoneExpr = sql<string | null>`coalesce(teachers.mobile_number, sales_contacts.lead_phone)`;
const createdAtExpr = sql<Date>`coalesce(teachers.created_at, sales_contacts.created_at)`;
// As text, not a Date: the column is a bare DATE, and reading it as a Date would
// make it midnight in the server's zone and render as the day before for anyone
// west of it. The demo form sends the same "YYYY-MM-DD" shape.
const preferredCallDateExpr = sql<string | null>`to_char(sales_contacts.preferred_call_date, 'YYYY-MM-DD')`;
const IST = "Asia/Kolkata";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const search = url.searchParams.get("search") || "";
    const stage = url.searchParams.get("stage") as SalesStage | null;
    const source = url.searchParams.get("source") as SalesContactSource | null;
    const tag = url.searchParams.get("leadTag");
    const assignedTo = url.searchParams.get("assignedTo");
    const onboarding=url.searchParams.get("onboarding");
    const followUpFilter = url.searchParams.get("followUpFilter") as "today" | "overdue" | "upcoming" | "unscheduled" | null;
    const signupDateFrom = url.searchParams.get("signupDateFrom");
    const signupDateTo = url.searchParams.get("signupDateTo");
    const myLeads = url.searchParams.get("myLeads") === "true";
    const openOverdue = url.searchParams.get("openOverdue") === "true";
    const sort = url.searchParams.get("sort") as SalesContactSort | null;
    const sortOrderParam = url.searchParams.get("sortOrder");
    const sortOrder = sortOrderParam === "asc" || sortOrderParam === "desc" ? sortOrderParam : null;
    const page = parseInt(url.searchParams.get("page") || "1", 10);
    const limit = parseInt(url.searchParams.get("limit") || "20", 10);
    const offset = (page - 1) * limit;

    // Fetch Stats
    const [rawStats, demoRequestRow] = await Promise.all([
      db
        .selectFrom("salesContacts")
        .select(["stage", (eb) => eb.fn.count<string>("id").as("count")])
        .groupBy("stage")
        .execute(),
      db
        .selectFrom("salesContacts")
        .select((eb) => eb.fn.count<string>("id").as("count"))
        .where(sql<boolean>`source = 'demo_request' or preferred_call_date is not null`)
        .executeTakeFirst(),
    ]);

    const stats = {
      total: 0,
      new: 0,
      informed: 0,
      followUp: 0,
      qualified: 0,
      converted: 0,
      notInterested: 0,
      demoRequests: parseInt(demoRequestRow?.count || "0", 10),
    };

    for (const row of rawStats) {
      const count = parseInt(row.count, 10);
      stats.total += count;
      if (row.stage === "new") stats.new = count;
      if (row.stage === "informed") stats.informed = count;
      if (row.stage === "follow_up") stats.followUp = count;
      if (row.stage === "qualified") stats.qualified = count;
      if (row.stage === "converted") stats.converted = count;
      if (row.stage === "not_interested") stats.notInterested = count;
    }

    // Build main query. LEFT join: demo-request leads have no user row yet.
    let baseQuery = db
      .selectFrom("salesContacts")
      .leftJoin("teachers", "salesContacts.userId", "teachers.id")
      .leftJoin("admins", "salesContacts.assignedToAdminId", "admins.id");

    if (search) {
      const searchQuery = `%${search}%`;
      baseQuery = baseQuery.where((eb) =>
        eb.or([
          eb(displayNameExpr, "ilike", searchQuery),
          eb(emailExpr, "ilike", searchQuery),
          eb(phoneExpr, "ilike", searchQuery),
          eb("teachers.academyName","ilike",searchQuery),
          eb("salesContacts.leadName","ilike",searchQuery),
          sql<boolean>`sales_contacts.user_id::text = ${search.replace(/^#/,"")}`,
        ])
      );
    }

    if (stage) {
      baseQuery = baseQuery.where("salesContacts.stage", "=", stage);
    }

    if (source === "demo_request") {
      baseQuery = baseQuery.where(sql<boolean>`(sales_contacts.source = 'demo_request' or sales_contacts.preferred_call_date is not null)`);
    } else if(source==="contact") {
      baseQuery = baseQuery.where(sql<boolean>`(cardinality(sales_contacts.enquiry_sources)>0 or sales_contacts.source='contact')`);
    } else if(source==="signup") {
      baseQuery=baseQuery.where("salesContacts.userId","is not",null);
    }
    if(tag){
      baseQuery=baseQuery.where(sql<boolean>`(${tag} = any(teachers.onboarding_tags) OR ${tag} = any(sales_contacts.enquiry_sources) OR ${tag} = any(teachers.teaching_channels) OR teachers.current_occupation=${tag} OR teachers.student_range=${tag} OR teachers.launch_timeline=${tag})`);
    }

    if(onboarding==="guest") baseQuery=baseQuery.where("salesContacts.userId","is",null);
    if(onboarding==="complete") baseQuery=baseQuery.where("teachers.onboardingCompleted","=",true);
    if(onboarding==="pending") baseQuery=baseQuery.where("salesContacts.userId","is not",null).where(sql<boolean>`teachers.onboarding_completed is not true`);
    if(url.searchParams.get("unassigned")==="true") baseQuery=baseQuery.where("salesContacts.assignedToAdminId","is",null);
    if (assignedTo) {
      const assignedToId = parseInt(assignedTo, 10);
      if (!isNaN(assignedToId)) {
        baseQuery = baseQuery.where("salesContacts.assignedToAdminId", "=", assignedToId);
      }
    }

    if (myLeads) {
      baseQuery = baseQuery.where("salesContacts.assignedToAdminId", "=", admin.id);
    }

    const today=sql<Date>`(now() AT TIME ZONE 'Asia/Kolkata')::date`;
    if(followUpFilter==="unscheduled")baseQuery=baseQuery.where("salesContacts.followUpDate","is",null);
    if(followUpFilter==="today")baseQuery=baseQuery.where("salesContacts.followUpDate","=",today);
    if(followUpFilter==="overdue")baseQuery=baseQuery.where("salesContacts.followUpDate","<",today);
    if(followUpFilter==="upcoming")baseQuery=baseQuery.where("salesContacts.followUpDate",">",today);

    if (signupDateFrom) {
      baseQuery = baseQuery.where(sql<Date>`greatest(${createdAtExpr},sales_contacts.last_enquiry_at)`, ">=", istStart(signupDateFrom));
    }

    if (signupDateTo) {
      baseQuery = baseQuery.where(sql<Date>`greatest(${createdAtExpr},sales_contacts.last_enquiry_at)`, "<", istStart(signupDateTo,1));
    }

    // The Overview's overdue follow-ups tile uses this exact condition, so its link lands on the same rows.
    if (openOverdue) {
      baseQuery = baseQuery.where(
        sql<boolean>`sales_contacts.stage IN ('new', 'informed', 'follow_up', 'qualified') AND sales_contacts.follow_up_date < (now() AT TIME ZONE ${IST})::date`
      );
    }

    // Count total matched
    const countResult = await baseQuery
      .select((eb) => eb.fn.count<string>("salesContacts.id").as("count"))
      .executeTakeFirstOrThrow();
    const totalCount = parseInt(countResult.count, 10);
    const totalPages = Math.ceil(totalCount / limit);

    /* Without an explicit order each sort keeps its original direction. Leads never called count as the least recently called. */
    const asc = sortOrder
      ? sortOrder === "asc"
      : sort === "follow_up_date" || sort === "last_contacted" || sort === "name" || sort === "stage";
    const dir = asc ? sql`ASC` : sql`DESC`;
    const orderExpr =
      sort === "follow_up_date"
        ? sql`sales_contacts.follow_up_date ${dir} NULLS LAST`
        : sort === "last_contacted"
          ? sql`(select max(sn.created_at) from sales_contact_notes sn where sn.sales_contact_id=sales_contacts.id and sn.disposition is not null) ${dir} ${asc ? sql`NULLS FIRST` : sql`NULLS LAST`}`
          : sort === "name"
            ? sql`lower(${displayNameExpr}) ${dir} NULLS LAST`
            : sort === "stage"
              ? sql`sales_contacts.stage ${dir}`
              : sql`greatest(${createdAtExpr},sales_contacts.last_enquiry_at) ${dir}`;

    // Fetch paginated contacts
    const contactsRows = await baseQuery
      .select([
        "salesContacts.id",
        "salesContacts.userId",
        "salesContacts.deviceSummary",
        "salesContacts.source",
        "salesContacts.leadExpertise",
        preferredCallDateExpr.as("preferredCallDate"),
        "salesContacts.preferredCallSlot",
        displayNameExpr.as("displayName"),
        emailExpr.as("email"),
        phoneExpr.as("mobileNumber"),
        "teachers.academyName",
        "teachers.location",
        "salesContacts.stage",
        createdAtExpr.as("signedUpAt"),
        "salesContacts.createdAt as importedAt",
        "salesContacts.updatedAt",
        "salesContacts.assignedToAdminId",
        "admins.fullName as assignedToAdminName",
        "salesContacts.lastEnquiryAt",
        "salesContacts.followUpDate",
        sql<Date|null>`(select max(sn.created_at) from sales_contact_notes sn where sn.sales_contact_id=sales_contacts.id and sn.disposition is not null)`.as("lastContactedAt"),
        sql<boolean>`coalesce(teachers.onboarding_completed, false)`.as("onboardingCompleted"),
        "teachers.teachingCategories",
        "teachers.targetExams",
        "teachers.teachingExperienceLevel",
        "teachers.currentOccupation",
        "teachers.goals",
        "salesContacts.enquirySources",
        "teachers.onboardingTags",
        "teachers.teachingChannels",
        "teachers.onboardingIntents",
        "teachers.studentRange",
        "teachers.launchTimeline",
        "teachers.discoverySource",
        "teachers.schoolCollegeName",
        "teachers.signupSource",
        "teachers.productInterest",
        "teachers.expertiseAreas",
        "teachers.languages",
        "teachers.bio",
        "teachers.tagline",
      ])
      .orderBy(orderExpr)
      .orderBy("salesContacts.id", "desc")
      .limit(limit)
      .offset(offset)
      .execute();

    // Fetch latest 5 notes per contact
    const contactIds = contactsRows.map((c) => c.id);
    const notesMap: Record<number, ContactNote[]> = {};

    if (contactIds.length > 0) {
      const rawNotes = await db
        .selectFrom("salesContactNotes")
        .distinctOn("salesContactId")
        .select(["salesContactId","id","createdAt","note","createdBy","disposition"])
        .where("salesContactId", "in", contactIds)
        .orderBy("salesContactId").orderBy("createdAt","desc").orderBy("id","desc")
        .execute();

      for (const note of rawNotes) {
        if (!notesMap[note.salesContactId]) {
          notesMap[note.salesContactId] = [];
        }
        if (!notesMap[note.salesContactId].length) {
          notesMap[note.salesContactId].push({
            id: note.id,
            note: note.note,
            createdBy: note.createdBy,
            createdAt: note.createdAt,
            disposition: note.disposition,
          });
        }
      }
    }

    const missing = contactsRows.flatMap(c => c.userId && !c.deviceSummary ? [c.userId] : []);
    const devices = new Map<number, string>();
    if (missing.length) {
      const rows = await db.selectFrom("subscriptionTransactions")
        .distinctOn("teacherId")
        .select(["teacherId", "clientDeviceType", "clientDeviceBrand", "clientDeviceModel",
          "clientOs", "clientBrowser", "clientAppVersion"])
        .where("teacherId", "in", missing)
        .where(sql<boolean>`coalesce(nullif(client_device_type::text, 'unknown'), client_os, client_browser, client_device_model, client_device_brand, client_app_version) is not null`)
        .orderBy("teacherId").orderBy("createdAt", "desc").orderBy("id", "desc").execute();
      for (const row of rows) {
        const label = describeDevice(row, "Subscription");
        if (row.teacherId && label) devices.set(row.teacherId, label);
      }
    }
    const contacts = contactsRows.map((c) => ({
      ...c,
      deviceSummary: c.deviceSummary ?? (c.userId ? devices.get(c.userId) : null) ?? null,
      notes: notesMap[c.id] || [],
    }));

    return new Response(
      superjson.stringify({
        contacts,
        totalCount,
        currentPage: page,
        totalPages,
        stats,
      } satisfies OutputType),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error fetching sales contacts:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
