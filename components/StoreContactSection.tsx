import React, { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { storeContactSchema, type StoreContact } from "../helpers/storePages";
import { useSaveStoreContact } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import panel from "./StoreDomainSection.module.css";
import styles from "./StoreContactSection.module.css";

type Key = keyof StoreContact;
type Field = { key: Key; label: string; hint?: string; wide?: boolean; input?: React.InputHTMLAttributes<HTMLInputElement> };

const GROUPS: { title: string; text: string; fields: Field[] }[] = [
  {
    title: "Support",
    text: "Where students write or call for help. Messages from the form on your Contact page go to this email.",
    fields: [
      { key: "supportEmail", label: "Email", input: { type: "email", inputMode: "email" } },
      { key: "supportPhone", label: "Phone", input: { type: "tel" } },
      { key: "supportWhatsapp", label: "WhatsApp", input: { type: "tel" } },
      { key: "supportHours", label: "Hours", input: { placeholder: "Mon to Sat, 10 am to 6 pm" } },
    ],
  },
  {
    title: "Business",
    text: "The name and address behind your website.",
    fields: [
      { key: "businessName", label: "Legal name", hint: "Your own name if you have no registered business." },
      { key: "city", label: "City and state", hint: "Your terms name its courts for disputes.", input: { placeholder: "Pune, Maharashtra" } },
      { key: "address", label: "Postal address", wide: true },
    ],
  },
  {
    title: "Grievance officer",
    text: "The person who handles complaints. This can be you.",
    fields: [
      { key: "grievanceName", label: "Name" },
      { key: "grievanceRole", label: "Role", input: { placeholder: "Owner" } },
      { key: "grievanceEmail", label: "Email", input: { type: "email", inputMode: "email" } },
      { key: "grievancePhone", label: "Phone", input: { type: "tel" } },
    ],
  },
];

/** The details on the website's Contact page. Legal pages are filled from the same details. */
export const StoreContactSection = ({ info }: { info: StoreInfo }) => {
  const id = useId();
  const [values, setValues] = useState(info.contact);
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const save = useSaveStoreContact();
  const published = info.pages.some((page) => page.published);

  useEffect(() => {
    if (!touched) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [touched]);

  const set = (key: Key, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setTouched(true);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = storeContactSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<Key, string>> = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as Key] ??= issue.message;
      setErrors(next);
      document.getElementById(`${id}-${Object.keys(next)[0]}`)?.focus();
      return;
    }
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        setValues(saved.contact);
        setTouched(false);
        toast.success("Contact details saved.");
      },
      onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again."),
    });
  };

  return (
    <section className={panel.panel} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={panel.title}>
        Contact details
      </h2>
      <p className={panel.text}>
        Everything here is public on your website's Contact page. Leave a field empty to keep it off.
        {!info.contactSaved && " We started with the details on your profile. Check them and save."}
      </p>
      <form className={styles.form} onSubmit={submit} noValidate>
        {GROUPS.map((group) => (
          <fieldset key={group.title} className={styles.group} disabled={!info.canChange}>
            <legend className={styles.legend}>{group.title}</legend>
            <p className={panel.note}>{group.text}</p>
            <div className={styles.fields}>
              {group.fields.map(({ key, label, hint, wide, input }) => {
                const fieldId = `${id}-${key}`;
                const note = errors[key] ?? hint;
                const shared = {
                  id: fieldId,
                  value: values[key],
                  "aria-invalid": errors[key] ? true : undefined,
                  "aria-describedby": note ? `${fieldId}-note` : undefined,
                };
                return (
                  <div key={key} className={`${styles.field} ${wide ? styles.wide : ""}`}>
                    <label className={panel.label} htmlFor={fieldId}>
                      {label}
                    </label>
                    {key === "address" ? (
                      <Textarea {...shared} rows={3} onChange={(event) => set(key, event.target.value)} />
                    ) : (
                      <Input {...input} {...shared} onChange={(event) => set(key, event.target.value)} />
                    )}
                    {note && (
                      <p id={`${fieldId}-note`} className={panel.fieldStatus} data-tone={errors[key] ? "error" : undefined}>
                        {note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
        {published && (
          <p className={panel.note}>
            Published legal pages keep the details they were published with. If you change something here, edit those pages too.
          </p>
        )}
        <div className={panel.actions}>
          <Button type="submit" disabled={!info.canChange || save.isPending || (info.contactSaved && !touched)}>
            {save.isPending ? "Saving..." : "Save contact details"}
          </Button>
        </div>
      </form>
    </section>
  );
};
