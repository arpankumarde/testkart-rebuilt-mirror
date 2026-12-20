import { sql } from "kysely";
import { db } from "./db";
import type { SearchPredicate } from "./siteSearchServer";
import { educatorProbePatterns,rankEducators,type EducatorCandidate,type EducatorMatch } from "./askAiEducatorQuery";
import { getOrganizationProfilePath } from "./organizationRoutes";
import type { OrganizationTypeValue } from "../endpoints/teacher/organizations/create_POST.schema";

/** Look up only public display names and public profile slugs. Do not read
 * contact info, legal names, account metadata or unpublished products. */
export async function resolveAskAiEducators(question:string,explicitName:string|undefined,examNames:string[],singleton?:string):Promise<EducatorMatch[]> {
  const patterns=educatorProbePatterns(question,explicitName,singleton);
  if(!patterns.length)return [];
  const {rows}=await sql<EducatorCandidate>`
    (SELECT 'teacher' AS kind,id::text AS id,display_name AS name,slug,NULL::text AS "orgType"
      FROM teachers WHERE is_active=true AND slug IS NOT NULL AND
      (display_name ILIKE ANY(${patterns}::text[]) OR slug ILIKE ANY(${patterns}::text[]))
      ORDER BY length(display_name),id LIMIT 120)
    UNION ALL
    (SELECT 'organization' AS kind,id::text AS id,name,slug,org_type::text AS "orgType"
      FROM organizations WHERE is_active=true AND slug IS NOT NULL AND
      (name ILIKE ANY(${patterns}::text[]) OR slug ILIKE ANY(${patterns}::text[]))
      AND EXISTS(SELECT 1 FROM organization_teachers ot WHERE ot.organization_id=organizations.id AND ot.status='approved')
      ORDER BY length(name),id LIMIT 120)
  `.execute(db);
  return rankEducators(rows,question,explicitName,examNames,singleton);
}

export function educatorPredicate(matches:EducatorMatch[]):SearchPredicate {
  if(!matches.length)return sql<boolean>`true`;
  const teacherIds=matches.filter(m=>m.candidate.kind==="teacher").map(m=>Number(m.candidate.id));
  const orgIds=matches.filter(m=>m.candidate.kind==="organization").map(m=>m.candidate.id);
  return sql<boolean>`(
    teachers.is_active=true AND teachers.slug IS NOT NULL AND (
      teachers.id=ANY(${teacherIds}::int[]) OR EXISTS(
        SELECT 1 FROM organization_teachers ot JOIN organizations o ON o.id=ot.organization_id
        WHERE ot.teacher_id=teachers.id AND ot.status='approved' AND o.is_active=true
        AND ot.organization_id=ANY(${orgIds}::uuid[])
      )
    )
  )`;
}
export function educatorProfile(match:EducatorMatch):{title:string;href:string}{
  const c=match.candidate;
  return {title:c.name,href:c.kind==="teacher"?"/expert/"+encodeURIComponent(c.slug):getOrganizationProfilePath(c.orgType as OrganizationTypeValue,encodeURIComponent(c.slug))};
}