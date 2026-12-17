import React, { useId, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "./Button";
import { Form, FormControl, FormItem, FormLabel, FormMessage, useForm } from "./Form";
import { PasswordInput } from "./PasswordInput";
import { useChangeAdminPassword } from "../helpers/useAdminSessions";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import { schema as changeSchema } from "../endpoints/admin/profile/change-password_POST.schema";
import styles from "./AdminPasswordSection.module.css";

const formSchema = changeSchema
  .extend({ confirmPassword: z.string().min(1, "Re-enter your new password") })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "Choose a password different from your current one",
    path: ["newPassword"],
  });

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };

const FIELDS = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
] as const;

/** Lets an admin change their own password. Shown on the admin Profile page. */
export const AdminPasswordSection = ({ email }: { email: string }) => {
  const titleId = useId();
  const changePassword = useChangeAdminPassword();
  const [error, setError] = useState<string | null>(null);
  const form = useForm({ defaultValues: EMPTY, schema: formSchema });

  const handleSubmit = (values: z.infer<typeof formSchema>) => {
    setError(null);
    changePassword.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      {
        onSuccess: () => {
          form.setValues(EMPTY);
          toast.success("Password changed. Your other devices are signed out.");
        },
        onError: (err) => setError(parseErrorMessage(err)),
      }
    );
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title}>
          Password
        </h2>
        <p className={styles.description}>
          Use at least 8 characters. Changing it signs out your other devices and disconnects connected AI apps.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className={styles.form}>
          {/* Tells password managers which account the new password belongs to. */}
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
          {FIELDS.map((field) => (
            <FormItem key={field.name} name={field.name} className={styles[field.name]}>
              <FormLabel>{field.label}</FormLabel>
              <FormControl>
                <PasswordInput
                  autoComplete={field.autoComplete}
                  disabled={changePassword.isPending}
                  value={form.values[field.name]}
                  onChange={(e) => {
                    const value = e.target.value;
                    form.setValues((prev) => ({ ...prev, [field.name]: value }));
                    setError(null);
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          ))}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <Button type="submit" disabled={changePassword.isPending}>
              {changePassword.isPending ? "Changing..." : "Change password"}
            </Button>
          </div>
        </form>
      </Form>
    </section>
  );
};