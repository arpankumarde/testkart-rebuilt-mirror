import { cbseExamName, conductingBody, titleRelevance } from "./examNewsMockTestMatch";

describe("cbseExamName", () => {
  it("names the CBSE exam of the same class when the story links to CBSE", () => {
    expect(cbseExamName("Arunachal Pradesh Board Class 12", "https://www.cbse.gov.in/")).toBe("CBSE Class 12");
    expect(cbseExamName("Arunachal Pradesh Board Class 10", '<a href="https://cbseacademic.nic.in/">')).toBe("CBSE Class 10");
  });

  it("leaves other boards alone, CGBSE included", () => {
    expect(cbseExamName("Chhattisgarh Board Class 12", "https://cgbse.nic.in/")).toBeNull();
    expect(cbseExamName("AISSEE 2027", "https://www.cbse.gov.in/")).toBeNull();
  });
});

describe("conductingBody", () => {
  it("reads the opening acronym of an exam name or headline", () => {
    expect(conductingBody("BPSC TRE")).toBe("BPSC");
    expect(conductingBody(" UPSSSC PET ")).toBe("UPSSSC");
    expect(conductingBody("UPPSC Medical Officer Exam Date 2026 Out")).toBe("UPPSC");
  });

  it("ignores state names, two-letter prefixes and mixed words", () => {
    expect(conductingBody("UP Police Constable")).toBeNull();
    expect(conductingBody("Rajasthan Board Class 10")).toBeNull();
    expect(conductingBody("CSIR-NML Technician Recruitment 2026")).toBeNull();
    expect(conductingBody("")).toBeNull();
  });
});

describe("titleRelevance", () => {
  it("counts the exam's words in the title, whole words only", () => {
    expect(titleRelevance("UP POLICE CONSTABLE DIVYASTRA : 25 MOCKS", "UP Police Constable")).toBe(3);
    expect(titleRelevance("UP Police Sub Inspector (SI) full Mock Test", "UP Police Constable")).toBe(2);
    expect(titleRelevance("Bihar Board Class 12 Biology Mock Tests", "BPSC")).toBe(0);
    expect(titleRelevance("UPPSC Mains Test Series", "UPSC")).toBe(0);
  });

  it("ignores years and generic words", () => {
    expect(titleRelevance("SSC Exam Recruitment 2026", "HPRCA Teacher Recruitment 2026")).toBe(0);
  });
});