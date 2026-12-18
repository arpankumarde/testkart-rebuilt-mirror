import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useCompleteOnboardingMutation } from "../helpers/useTeacherOnboarding";
import { useSaveLiveTeachingContactMutation } from "../helpers/useLiveTeaching";
import { useAuth } from "../helpers/useAuth";
import { sanitizeMobileInput } from "../helpers/normalizePhoneNumber";
import { toast } from "sonner";
import { Button } from "./Button";
import { Input } from "./Input";
import { Spinner } from "./Spinner";
import { channels, ranges, intents, timelines, choose } from "../helpers/teacherLeadProfile";
import type { InputType } from "../endpoints/teacher/onboarding/complete_POST.schema";
import type { ExamFocusItem } from "../helpers/examFocusShared";
import { ExamFocusPicker } from "./ExamFocusPicker";
import {
  OCCUPATION_HINT,
  OCCUPATION_OPTIONS,
  OTHER_OCCUPATION,
  OTHER_OCCUPATION_MAX,
  occupationError,
  occupationValue,
} from "../helpers/teacherOccupation";
import { Check, ChevronLeft, X } from "lucide-react";
import styles from "./TeacherOnboardingQuiz.module.css";

const TEACHING_CATEGORIES = ["School", "College", "Government Exams", "Competitive Exams", "Skills", "Language", "Other"];
const COMMON_SUBJECTS = ["Mathematics", "Physics", "Chemistry", "Biology", "English", "Reasoning", "Aptitude", "History", "Geography", "Political Science", "Economics", "Computer Science", "General Knowledge", "Hindi", "Accountancy"];
const MOBILE_PATTERN = /^[6-9]\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface TagsInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

function TagsInput({ value, onChange, placeholder }: TagsInputProps) {
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const addTags = (raw: string) => {
    const seen = new Set(value.map((t) => t.toLowerCase()));
    const next = [...value];
    for (const piece of raw.split(/[,\n]/)) {
      const tag = piece.trim();
      if (!tag || seen.has(tag.toLowerCase())) continue;
      seen.add(tag.toLowerCase());
      next.push(tag);
    }
    if (next.length > value.length) onChange(next);
  };

  const removeTag = (tagToRemove: string) => {
    onChange(value.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTags(inputValue);
      setInputValue("");
    } else if (e.key === "Backspace" && !inputValue && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parts = e.target.value.split(",");
    const pending = parts.pop() ?? "";
    if (parts.length === 0) {
      setInputValue(pending);
      return;
    }
    addTags(parts.join(","));
    setInputValue(pending.trimStart());
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (!/[,\n]/.test(pasted)) return;
    e.preventDefault();
    const { selectionStart, selectionEnd } = e.currentTarget;
    addTags(
      inputValue.slice(0, selectionStart ?? inputValue.length) + pasted + inputValue.slice(selectionEnd ?? inputValue.length)
    );
    setInputValue("");
  };

  // Chips cover the common subjects; the field lists only the ones typed in.
  const custom = value.filter((tag) => !COMMON_SUBJECTS.includes(tag));

  return (
    <div className={styles.tagsContainer} onClick={() => inputRef.current?.focus()}>
      {custom.map((tag) => (
        <span key={tag} className={styles.tag}>
          {tag}
          <button
            type="button"
            className={styles.tagRemove}
            onClick={(e) => {
              e.stopPropagation();
              removeTag(tag);
            }}
            aria-label={`Remove ${tag}`}
          >
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        className={styles.tagInput}
        value={inputValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={() => {
          if (!inputValue.trim()) return;
          addTags(inputValue);
          setInputValue("");
        }}
        aria-label="Add another subject"
        placeholder={placeholder}
      />
    </div>
  );
}

interface OtherInputProps {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  label: string;
}

function OtherInput({ value, onChange, onCommit, label }: OtherInputProps) {
  return (
    <div className={styles.otherInputContainer}>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onCommit();
          }
        }}
        onBlur={onCommit}
        aria-label={label}
        placeholder="Type it here"
        autoFocus
      />
    </div>
  );
}

const Chips = ({
  options,
  selected,
  onToggle,
  label,
  single = false,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  label: string;
  single?: boolean;
}) => (
  <div className={styles.chips} role={single ? "radiogroup" : "group"} aria-label={label}>
    {options.map((option) => {
      const on = selected.includes(option);
      return (
        <button
          key={option}
          type="button"
          className={`${styles.chip} ${on ? styles.chipOn : ""}`}
          role={single ? "radio" : undefined}
          aria-checked={single ? on : undefined}
          aria-pressed={single ? undefined : on}
          onClick={() => onToggle(option)}
        >
          {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          {option}
        </button>
      );
    })}
  </div>
);

type StepKey = "contact" | "occupation" | "intent" | "channels" | "size" | "teach" | "launch";
const STEP_LABELS: Record<StepKey,string> = {
  contact:"Contact", occupation:"About you", intent:"Goals", channels:"Where", size:"Students", teach:"Subjects", launch:"Launch"
};
export function TeacherOnboardingQuiz() {
  const { authState } = useAuth();
  const authUser = authState.type === "authenticated" ? authState.user : null;
  // Fixed at mount so the step count cannot shift once the contact step saves.
  const [contactNeeds] = useState(() => ({
    mobile: !authUser?.mobileNumber,
    email: !authUser?.email,
  }));
  const hasContactStep = contactNeeds.mobile || contactNeeds.email;
  const [places,setPlaces] = useState<string[]>([]);
  const [size,setSize] = useState("");
  const [goals,setGoals] = useState<string[]>([]);
  const [launch,setLaunch] = useState("");
  const buyer = goals.includes(intents[8]);
  const starting = places.includes(channels[7]);
  const steps: StepKey[] = [...(hasContactStep ? (["contact"] as const) : []), "occupation", "intent"];
  if (!buyer) {
    steps.push("channels");
    if (!starting) steps.push("size");
    steps.push("teach","launch");
  }

  const [currentStep, setCurrentStep] = useState(0);
  const totalSteps = steps.length;
  const step = steps[currentStep];
  const navigate = useNavigate();
  const completeMutation = useCompleteOnboardingMutation();
  const saveContactMutation = useSaveLiveTeachingContactMutation();
  const [contactSaved, setContactSaved] = useState(false);

  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [occupation, setOccupation] = useState("");
  const [otherOccupation, setOtherOccupation] = useState("");
  const [teachingCategories, setTeachingCategories] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [examFocus, setExamFocus] = useState<ExamFocusItem[]>([]);
  const [otherCategory, setOtherCategory] = useState("");

  const toggle = (state: string[], setter: (v: string[]) => void) => (value: string) =>
    setter(state.includes(value) ? state.filter((v) => v !== value) : [...state, value]);

  const commitOther = (value: string, list: string[], setList: (v: string[]) => void, clear: () => void) => {
    const trimmed = value.trim();
    if (trimmed && !list.includes(trimmed)) {
      setList([...list, trimmed]);
      clear();
    }
  };

  const stepError = (): string | null => {
    switch (step) {
      case "contact":
        if (contactNeeds.mobile && !MOBILE_PATTERN.test(mobileNumber)) return "Enter a valid 10-digit mobile number";
        if (contactNeeds.email && !EMAIL_PATTERN.test(email.trim())) return "Enter a valid email address";
        return null;
      case "occupation":
        return occupationError(occupation, otherOccupation);
      case "teach":
        if (teachingCategories.filter((c) => c !== "Other").length === 0) return "Pick at least one thing you teach";
        if (subjects.length === 0) return "Pick or type at least one subject";
        return examFocus.length ? null : "Pick at least one exam";
      case "intent": return goals.length ? null : "Pick a goal";
      case "channels": return places.length ? null : "Select where you teach";
      case "size": return size ? null : "Select a student range";
      case "launch": return launch ? null : "Select a timeline";
    }
  };

  const onSubmit = async () => {
    const signupSource = localStorage.getItem("testkart_signup_source") || undefined;
    const payload: InputType = {
      currentOccupation: occupationValue(occupation, otherOccupation),
      teachingCategories: buyer ? [] : teachingCategories.filter(c=>c!=="Other"),
      subjects: buyer ? [] : subjects,
      examIds: buyer ? undefined : examFocus.map(exam=>exam.id),
      onboardingIntents: goals as InputType["onboardingIntents"],
      teachingChannels: buyer ? undefined : places as InputType["teachingChannels"],
      studentRange: buyer ? undefined : starting ? ranges[0] : size as InputType["studentRange"],
      launchTimeline: buyer ? undefined : launch as InputType["launchTimeline"],
      contentTypes: goals.flatMap(g=>g===intents[3]?["Mock Tests"]:g===intents[4]?["Courses","Study Notes"]:g===intents[5]?["Live Classes"]:[]),
      languages: [],
      signupSource,
      mobileNumber: contactNeeds.mobile ? mobileNumber : undefined,
      email: contactNeeds.email ? email.trim().toLowerCase() : undefined,
    };

    try {
      await completeMutation.mutateAsync(payload);
      toast.success(buyer ? "Browse student resources. Your account remains a teacher account." : "Welcome to Testkart. Your dashboard is ready.");
      localStorage.removeItem("testkart_signup_source");
      navigate(buyer ? "/study-notes" : "/teacher/dashboard", {replace:true});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your answers were not saved. Try again.");
    }
  };

  const isLastStep = currentStep === totalSteps - 1;

  const saveContact = async () => {
    try {
      const saved = await saveContactMutation.mutateAsync({
        mobileNumber: contactNeeds.mobile ? mobileNumber : undefined,
        email: contactNeeds.email ? email.trim().toLowerCase() : undefined,
      });
      if (saved.mobileNumber) setMobileNumber(saved.mobileNumber);
      if (saved.email) setEmail(saved.email);
      setContactSaved(true);
      setCurrentStep((s) => s + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your details were not saved. Try again.");
    }
  };

  const handleContinue = () => {
    if (step === "contact" && contactSaved) {
      setCurrentStep((s) => s + 1);
      return;
    }
    const error = stepError();
    if (error) {
      toast.error(error);
      return;
    }
    if (step === "contact") {
      void saveContact();
    } else if (isLastStep) {
      void onSubmit();
    } else {
      setCurrentStep((s) => s + 1);
    }
  };

  const isSaving = completeMutation.isPending || saveContactMutation.isPending;

  return (
    <div className={styles.quizContainer}>
      <ol className={styles.track} aria-label={`Step ${currentStep + 1} of ${totalSteps}`}>
        {steps.map((key, index) => (
          <li
            key={key}
            className={`${styles.trackStep} ${index < currentStep ? styles.trackDone : ""} ${index === currentStep ? styles.trackCurrent : ""}`}
            aria-current={index === currentStep ? "step" : undefined}
          >
            <span className={styles.trackBar} aria-hidden="true" />
            <span className={styles.trackLabel}>{STEP_LABELS[key]}</span>
          </li>
        ))}
      </ol>

      <div className={styles.card}>
        {step === "contact" && (
          <div className={styles.question} key="contact">
            <h2 className={styles.questionTitle}>How can we reach you?</h2>
            <p className={styles.questionHint}>
              {contactSaved
                ? "Saved to your account. You can change it later in Settings."
                : "We need this to set up your teacher account."}
            </p>
            <div className={styles.fields}>
              {contactNeeds.mobile && (
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Mobile number</span>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(sanitizeMobileInput(e.target.value))}
                    placeholder="10-digit mobile number"
                    disabled={contactSaved || saveContactMutation.isPending}
                  />
                </label>
              )}
              {contactNeeds.email && (
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Email address</span>
                  <Input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={contactSaved || saveContactMutation.isPending}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {step === "occupation" && (
          <div className={styles.question} key="occupation">
            <h2 className={styles.questionTitle}>What best describes you right now?</h2>
            <p className={styles.questionHint}>{OCCUPATION_HINT}</p>
            <Chips
              label="What you do now"
              options={[...OCCUPATION_OPTIONS]}
              selected={occupation ? [occupation] : []}
              onToggle={setOccupation}
              single
            />
            {occupation === OTHER_OCCUPATION && (
              <div className={styles.otherInputContainer}>
                <Input
                  value={otherOccupation}
                  onChange={(e) => setOtherOccupation(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleContinue();
                    }
                  }}
                  maxLength={OTHER_OCCUPATION_MAX}
                  aria-label="What you do"
                  placeholder="For example, home tutor"
                  autoFocus
                />
              </div>
            )}
          </div>
        )}

        {step === "intent" && <div className={styles.question} key="intent">
          <h2 className={styles.questionTitle}>What brings you to Testkart?</h2>
          <p className={styles.questionHint}>Choose all that apply. The free marketplace has no subscription cost. Fees apply to sales.</p>
          <Chips label="Your goals" options={[...intents]} selected={goals} onToggle={v=>setGoals(choose(goals,v,[intents[7],intents[8]]))}/>
          {buyer && <p className={styles.questionHint}>We'll take you to the student catalogue. Use a student account to purchase. Your teacher account stays unchanged.</p>}
        </div>}
        {step === "channels" && <div className={styles.question} key="channels">
          <h2 className={styles.questionTitle}>Where do you currently teach?</h2>
          <p className={styles.questionHint}>Choose all that apply.</p>
          <Chips label="Teaching channels" options={[...channels]} selected={places} onToggle={v=>setPlaces(choose(places,v,[channels[7]]))}/>
        </div>}
        {step === "size" && <div className={styles.question} key="size">
          <h2 className={styles.questionTitle}>How many students do you currently teach?</h2>
          <Chips single label="Student count" options={[...ranges]} selected={[size]} onToggle={setSize}/>
        </div>}
        {step === "teach" && (
          <div className={styles.question} key="teach">
            <h2 className={styles.questionTitle}>What do you teach?</h2>
            <p className={styles.questionHint}>Pick all that fit. Students use these to find you.</p>
            <Chips
              label="Teaching categories"
              options={TEACHING_CATEGORIES}
              selected={teachingCategories}
              onToggle={toggle(teachingCategories, setTeachingCategories)}
            />
            {teachingCategories.includes("Other") && (
              <OtherInput
                label="Something else you teach"
                value={otherCategory}
                onChange={setOtherCategory}
                onCommit={() => commitOther(otherCategory, teachingCategories, setTeachingCategories, () => setOtherCategory(""))}
              />
            )}
            <h3 className={styles.subTitle}>Subjects</h3>
            <Chips
              label="Subjects"
              options={COMMON_SUBJECTS}
              selected={subjects}
              onToggle={toggle(subjects, setSubjects)}
            />
            <TagsInput value={subjects} onChange={setSubjects} placeholder="Another subject? Type it and press Enter" />
            <h3 className={styles.subTitle}>Which exams do you prepare students for?</h3>
            <ExamFocusPicker value={examFocus} onChange={setExamFocus} />
          </div>
        )}

        {step === "launch" && <div className={styles.question} key="launch">
          <h2 className={styles.questionTitle}>When are you planning to launch?</h2>
          <Chips single label="Launch timeline" options={[...timelines]} selected={[launch]} onToggle={setLaunch}/>
        </div>}

        <div className={styles.actions}>
          {currentStep > 0 ? (
            <Button type="button" variant="ghost" onClick={() => setCurrentStep((s) => s - 1)}>
              <ChevronLeft size={18} /> Back
            </Button>
          ) : (
            <span />
          )}
          <button
            type="button"
            className={styles.continue}
            onClick={handleContinue}
            disabled={isSaving}
          >
            {isSaving ? (
              <>
                <Spinner size="sm" /> Saving
              </>
            ) : isLastStep ? (
              buyer ? "Browse study materials" : "Go to my dashboard"
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
