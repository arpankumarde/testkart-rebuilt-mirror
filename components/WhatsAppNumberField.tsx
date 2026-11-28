import React, { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "./Button";
import { PhoneNumberInput } from "./PhoneNumberInput";
import type { User } from "../helpers/User";
import { INDIAN_MOBILE_PATTERN } from "../helpers/whatsappNumber";
import { useSaveWhatsappNumber } from "../helpers/useWhatsappNumber";
import styles from "./WhatsAppNumberField.module.css";

interface WhatsAppNumberFieldProps {
  user: User;
  /** The host form's label class, so the field matches its neighbours. */
  labelClassName?: string;
}

/** Optional separate WhatsApp number for students and teachers; empty means WhatsApp uses the mobile number. */
export const WhatsAppNumberField: React.FC<WhatsAppNumberFieldProps> = ({ user, labelClassName }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const save = useSaveWhatsappNumber();
  const current = user.whatsappNumber ?? null;

  const startEdit = () => {
    setDraft(current ?? "");
    setEditing(true);
  };

  const submit = () => {
    save.mutate(draft, { onSuccess: () => setEditing(false) });
  };

  const shown = current ?? (user.mobileNumber ? `${user.mobileNumber} (same as mobile)` : "Not added");

  return (
    <div className={styles.field}>
      <span className={labelClassName ?? styles.label}>WhatsApp number</span>
      {editing ? (
        <div className={styles.editRow}>
          <div className={styles.input}>
            <PhoneNumberInput value={draft} onChange={setDraft} disabled={save.isPending} aria-label="WhatsApp number" autoFocus />
          </div>
          <div className={styles.actions}>
            <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="button" onClick={submit} disabled={!INDIAN_MOBILE_PATTERN.test(draft) || save.isPending}>
              {save.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.row}>
          <div className={styles.value}>
            <MessageCircle size={18} className={styles.icon} aria-hidden />
            <span>{shown}</span>
          </div>
          <div className={styles.actions}>
            <Button type="button" variant="outline" size="sm" onClick={startEdit}>
              {current ? "Change" : user.mobileNumber ? "Use a different number" : "Add"}
            </Button>
            {current && (
              <Button type="button" variant="ghost" size="sm" onClick={() => save.mutate(null)} disabled={save.isPending}>
                {user.mobileNumber ? "Use mobile number" : "Remove"}
              </Button>
            )}
          </div>
        </div>
      )}
      <p className={styles.hint}>Testkart sends WhatsApp messages here. If empty, we use your mobile number.</p>
    </div>
  );
};