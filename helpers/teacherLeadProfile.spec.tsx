import { channels, ranges, intents, timelines, choose, leadTags } from "./teacherLeadProfile";
import { schema } from "../endpoints/teacher/onboarding/complete_POST.schema";
const teacher={currentOccupation:"Independent teacher",teachingChannels:[channels[2]],studentRange:ranges[4],launchTimeline:timelines[0],onboardingIntents:[intents[1],intents[2]],teachingCategories:["School"],subjects:["Physics"],examIds:[1],languages:[],contentTypes:[]};
describe("Onboarding profiles",()=>{
  it("allows several goals and tags a large, immediate launch",()=>{
    expect(schema.safeParse(teacher).success).toBe(true);
    expect(leadTags(teacher.onboardingIntents,teacher.studentRange,teacher.launchTimeline)).toEqual(["Website lead","App lead","High potential","Hot lead"]);
  });
  it("keeps buyer intent exclusive and skips teaching questions",()=>{
    const buyer={currentOccupation:"Student",onboardingIntents:[intents[8]],languages:[],contentTypes:[],subjects:[],teachingCategories:[]};
    expect(schema.safeParse(buyer).success).toBe(true);
    expect(schema.safeParse({...buyer,onboardingIntents:[intents[8],intents[1]]}).success).toBe(false);
    expect(choose([intents[2]],intents[8],[intents[7],intents[8]])).toEqual([intents[8]]);
  });
  it("validates new and existing signup paths",()=>{
    expect(schema.safeParse({...teacher,examIds:[]}).success).toBe(false);
    expect(schema.safeParse({...teacher,teachingChannels:[channels[7]]}).success).toBe(false);
    expect(schema.safeParse({...teacher,teachingChannels:[channels[7]],studentRange:ranges[0]}).success).toBe(true);
    expect(schema.safeParse({teachingCategories:["School"],subjects:["Physics"],examIds:[1],languages:["Hindi"],contentTypes:["Courses"]}).success).toBe(true);
  });
});