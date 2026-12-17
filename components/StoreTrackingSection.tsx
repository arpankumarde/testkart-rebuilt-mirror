import React, { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { readTracking, trackerTextProblem, type TrackingKey } from "../helpers/storeTracking";
import { useSaveStoreTracking } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import { Input } from "./Input";
import form from "./StoreContactSection.module.css";
import panel from "./StoreDomainSection.module.css";
import styles from "./StoreTrackingSection.module.css";

type Field = { key: TrackingKey; label: string; hint: string; placeholder: string };

const GROUPS: { title: string; text: string; fields: Field[] }[] = [
  {
    title: "Visits and recordings",
    text: "See how many people come, where from, and how they use your website.",
    fields: [
      { key: "googleAnalytics", label: "Google Analytics", placeholder: "e.g. G-XXXXXXXXXX", hint: "Admin, Data streams, your stream, Measurement ID." },
      { key: "clarity", label: "Microsoft Clarity", placeholder: "e.g. abcde12345", hint: "Settings, Overview, Project ID." },
      { key: "hotjar", label: "Hotjar", placeholder: "e.g. 1234567", hint: "The site ID, or the code Hotjar gives you." },
    ],
  },
  {
    title: "Ads",
    text: "Measure visits and sales from your ads. Leave these empty if you do not advertise there.",
    fields: [
      { key: "metaPixel", label: "Meta Pixel", placeholder: "e.g. 123456789012345", hint: "Events Manager, Data sources. Covers Facebook and Instagram." },
      { key: "snapchat", label: "Snapchat Pixel", placeholder: "e.g. 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f", hint: "Ads Manager, Events Manager, Pixel ID." },
      { key: "googleAds", label: "Google Ads", placeholder: "e.g. AW-123456789", hint: "In the tag Google Ads gives you." },
      { key: "googleAdsLabel", label: "Google Ads purchase label", placeholder: "e.g. AbC-D_efG-h12_34567", hint: "The part after the slash. Needed to count sales." },
      { key: "linkedIn", label: "LinkedIn Insight Tag", placeholder: "e.g. 1234567", hint: "Campaign Manager, Partner ID." },
      { key: "linkedInConversion", label: "LinkedIn purchase conversion", placeholder: "e.g. 7654321", hint: "The conversion ID. Needed to count sales." },
    ],
  },
];

/** The teacher's own analytics and ad services. They load on this teacher's website only. */
export const StoreTrackingSection = ({ info }: { info: StoreInfo }) => {
  const id = useId();
  const [values, setValues] = useState(info.tracking);
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<TrackingKey, string>>>({});
  const save = useSaveStoreTracking();
  const privacy = info.pages.find((page) => page.kind === "privacy");
  const problem = privacy?.published && privacy.content ? trackerTextProblem(privacy.content, info.tracking) : null;

  useEffect(() => {
    if (!touched) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [touched]);

  const set = (key: TrackingKey, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setTouched(true);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const read = readTracking(values);
    const wrong = Object.keys(read.errors)[0];
    if (wrong) {
      setErrors(read.errors);
      document.getElementById(`${id}-${wrong}`)?.focus();
      return;
    }
    setErrors({});
    save.mutate(read.tracking, {
      onSuccess: (saved) => {
        setValues(saved.tracking);
        setTouched(false);
        toast.success("Tracking saved.");
      },
      onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again."),
    });
  };

  return (
    <section className={panel.panel} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={panel.title}>
        Tracking and ads
      </h2>
      <p className={panel.text}>
        Connect your own analytics and ad accounts. Paste the ID, or the whole code and we will find the ID in it. They run only on
        your website, at its teachapp.in address and your own domain. Page visits and paid orders are reported without the
        student's name or contact details, but Clarity and Hotjar record the screen, which can show them.
      </p>
      {problem && (
        <p className={styles.notice} role="status">
          Your published privacy policy needs an update. {problem} <Link to="/teacher/website/pages/privacy">Edit privacy policy</Link>
        </p>
      )}
      <form className={form.form} onSubmit={submit} noValidate>
        {GROUPS.map((group) => (
          <fieldset key={group.title} className={form.group} disabled={!info.canChange}>
            <legend className={form.legend}>{group.title}</legend>
            <p className={panel.note}>{group.text}</p>
            <div className={form.fields}>
              {group.fields.map(({ key, label, hint, placeholder }) => {
                const fieldId = `${id}-${key}`;
                return (
                  <div key={key} className={form.field}>
                    <label className={panel.label} htmlFor={fieldId}>
                      {label}
                    </label>
                    <Input
                      id={fieldId}
                      value={values[key]}
                      placeholder={placeholder}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={errors[key] ? true : undefined}
                      aria-describedby={`${fieldId}-note`}
                      onChange={(event) => set(key, event.target.value)}
                    />
                    <p id={`${fieldId}-note`} className={panel.fieldStatus} data-tone={errors[key] ? "error" : undefined}>
                      {errors[key] ?? hint}
                    </p>
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div className={panel.actions}>
          <Button type="submit" disabled={!info.canChange || save.isPending || !touched}>
            {save.isPending ? "Saving..." : "Save tracking"}
          </Button>
        </div>
      </form>
    </section>
  );
};
