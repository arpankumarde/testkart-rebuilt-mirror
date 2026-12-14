import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";
import { useAuth } from "../helpers/useAuth";
import type { User } from "../helpers/User";
import { useContactFormMutation } from "../helpers/useContactForm";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import { schema } from "../endpoints/contact/submit_POST.schema";
import styles from "./WhiteLabelEnquiryForm.module.css";

function profileFields(user?: User) {
  const digits = (user?.mobileNumber || "").replace(/\D/g, "");
  const phone = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return { name: user?.displayName?.slice(0,100) || "", email: user?.email || "", phone: /^[6-9]\d{9}$/.test(phone) ? phone : "", academy: user?.academyName?.slice(0,150) || "", domain: "", requirements: "" };
}
type Fields = ReturnType<typeof profileFields>;

function EnquiryForm({user}: {user?: User}) {
  const [values, setValues] = useState<Fields>(() => profileFields(user));
  const touched = useRef(new Set<keyof Fields>());
  const captcha = useRef<TurnstileWidgetHandle>(null);
  const sending = useRef(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const mutation = useContactFormMutation();
  useEffect(() => {
    const next = profileFields(user);
    setValues(current => {
      const updated = { ...current };
      for (const field of ["name", "email", "phone", "academy"] as const) {
        if (!touched.current.has(field) && !current[field] && next[field]) updated[field] = next[field];
      }
      return updated;
    });
  }, [user?.displayName, user?.email, user?.mobileNumber, user?.academyName]);

  const update = (field: keyof Fields, value: string) => {
    touched.current.add(field);
    setValues(previous => ({ ...previous, [field]: value }));
    setError("");
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || mutation.isSuccess) return;
    const requirements = values.requirements.trim();
    if (!requirements) { setError("Please tell us what you need for your academy."); return; }
    const message = [
      values.academy.trim() ? "Academy / institute: " + values.academy.trim() : "Academy / institute: Not provided",
      values.domain.trim() ? "Preferred domain: " + values.domain.trim() : "Preferred domain: Not provided",
      "Requirements:\n" + requirements,
    ].join("\n\n");
    const validated = schema.safeParse({ name: values.name.trim(), email: values.email.trim(), phone: values.phone, subject: "White-label request", source: "white-label", message });
    if (!validated.success) { setError(validated.error.issues[0]?.message || "Please check your details."); return; }
    sending.current = true;
    setChecking(true);
    setError("");
    try {
      const token = await captcha.current?.getToken();
      if (!token) { setError("Please complete the security check and try again."); return; }
      await mutation.mutateAsync({ ...validated.data, turnstileToken: token });
    } catch (err) {
      setError(parseErrorMessage(err) || "Could not send your request. Please try again.");
    } finally {
      setChecking(false);
      sending.current = false;
    }
  }

  if (mutation.isSuccess) {
    return <div className={styles.success} role="status"><CheckCircle2 size={36} aria-hidden="true"/><h3>Request received</h3><p>Your white-label enquiry has been submitted to the Testkart team. We will contact you using the details you provided.</p><Button variant="outline" onClick={() => { mutation.reset(); setError(""); setValues(previous => ({...previous, domain: "", requirements: ""})); }}>Send another enquiry</Button></div>;
  }

  const busy = checking || mutation.isPending;
  return <form className={styles.form} onSubmit={submit} aria-busy={busy}>
    {user && <p className={styles.prefill}>We've prefilled available contact details from your Testkart profile. You can edit them before sending.</p>}
    <div className={styles.fields}>
      <label>Full name *<Input autoComplete="name" required maxLength={100} value={values.name} disabled={busy} onChange={e=>update("name", e.target.value)}/></label>
      <label>Email address *<Input type="email" autoComplete="email" required maxLength={255} value={values.email} disabled={busy} onChange={e=>update("email", e.target.value)}/></label>
      <label>Mobile number (optional)<Input type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" maxLength={10} placeholder="10-digit mobile number" value={values.phone} disabled={busy} onChange={e=>update("phone", e.target.value.replace(/\D/g,"").slice(0,10))}/></label>
      <label>Academy / institute name (optional)<Input autoComplete="organization" maxLength={150} placeholder="Your academy name" value={values.academy} disabled={busy} onChange={e=>update("academy", e.target.value)}/></label>
    </div>
    <label>Preferred website domain (optional)<Input maxLength={253} placeholder="e.g. myacademy.in" value={values.domain} disabled={busy} onChange={e=>update("domain", e.target.value)}/></label>
    <label>What are you looking for? *<Textarea required rows={4} maxLength={4000} placeholder="Tell us about your academy, the features you need and your plans for launching." value={values.requirements} disabled={busy} onChange={e=>update("requirements", e.target.value)}/></label>
    <TurnstileWidget ref={captcha} appearance="always" size="flexible" theme="auto"/>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <Button type="submit" size="lg" disabled={busy} className={styles.submit}>{busy ? "Sending request…" : "Submit white-label request"} <Send size={17} aria-hidden="true"/></Button>
    <p className={styles.privacy}>We use these details to respond to your request. See our <Link to="/privacy">Privacy Policy</Link>.</p>
  </form>;
}

export function WhiteLabelEnquiryForm() {
  const { authState } = useAuth();
  if (authState.type === "loading") return <div className={styles.loading} role="status">Loading enquiry form…</div>;
  const user = authState.type === "authenticated" ? authState.user : undefined;
  return <EnquiryForm key={user ? user.role + ":" + user.id : "guest"} user={user}/>;
}
