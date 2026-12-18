import { z } from "zod";
import superjson from "superjson";
import { User } from "../../../helpers/User";
import { MAX_EXAM_FOCUS } from "../../../helpers/examFocusShared";
import { channels, ranges, intents, timelines } from "../../../helpers/teacherLeadProfile";
import { isValidOccupation } from "../../../helpers/teacherOccupation";

export const schema = z
  .object({
  onboardingIntents:z.array(z.enum(intents)).min(1).max(intents.length).optional(),
  teachingChannels:z.array(z.enum(channels)).min(1).max(channels.length).optional(),
  studentRange:z.enum(ranges).optional(),
  launchTimeline:z.enum(timelines).optional(),
  teachingCategories:z.array(z.string().trim().min(1)),
  subjects:z.array(z.string().trim().min(1)),
  // Official exam ids, saved as the teacher's exam focus. MCP callers may send official
  // exam names in targetExams instead.
  examIds: z.array(z.number().int().positive()).min(1).max(MAX_EXAM_FOCUS).optional(),
  targetExams: z.array(z.string()).min(1).max(MAX_EXAM_FOCUS).optional(),
  // Sent by the web quiz. Optional so MCP callers that skip it still complete onboarding.
  currentOccupation: z.string().trim().max(80, "Occupation must be 80 characters or fewer").optional(),
  // Asked by the original 10-step quiz; the current quiz leaves these out and
  // older MCP callers may still send them.
  teachingExperienceLevel: z.string().optional(),
  contentTypes:z.array(z.string()),
  languages:z.array(z.string()),
  goals: z.string().optional(),
  discoverySource: z.string().optional(),
  
  academyName: z.string().optional(),
  schoolCollegeName: z.string().optional(),
  location: z.string().optional(),
  websiteUrl: z.string().optional(),
  socialLinks: z
    .object({
      youtube: z.string().optional(),
      telegram: z.string().optional(),
      instagram: z.string().optional(),
      linkedin: z.string().optional(),
    })
    .optional(),
  signupSource: z.string().optional(),
  // Sent only when the account is missing them; the handler requires them then.
  mobileNumber: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit Indian mobile number")
    .optional(),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address").optional(),
  })
  .superRefine((v,ctx)=>{
    const fail=(field:string,message:string)=>ctx.addIssue({code:"custom",path:[field],message});
    const goals=v.onboardingIntents;
    if(goals){
      if(!v.currentOccupation || !isValidOccupation(v.currentOccupation)) fail("currentOccupation","Select your occupation");
      if(new Set(goals).size!==goals.length || (goals.length>1 && (goals.includes(intents[8]) || goals.includes(intents[7])))) fail("onboardingIntents","Select compatible goals");
      if(goals.includes(intents[8])){
        if(v.teachingChannels || v.studentRange || v.launchTimeline) fail("onboardingIntents","Student browsing excludes teaching details");
        return;
      }
      if(!v.teachingChannels?.length || (v.teachingChannels.includes(channels[7]) && (v.teachingChannels.length!==1 || v.studentRange!==ranges[0]))) fail("teachingChannels","Select teaching channels");
      if(!v.studentRange || !v.launchTimeline) fail("studentRange","Select student count and launch timeline");
    } else if(!v.languages.length || !v.contentTypes.length) fail("contentTypes","Select language and content type");
    if(!v.teachingCategories.length || !v.subjects.length) fail("subjects","Select categories and subjects");
    if(!v.examIds?.length && !v.targetExams?.length) fail("examIds","Please pick at least one exam");
  });

export type InputType = z.infer<typeof schema>;

export type OutputType = User;

export const postTeacherOnboardingComplete = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/teacher/onboarding/complete`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};