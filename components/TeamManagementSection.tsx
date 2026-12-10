import React, { useState } from "react";
import * as z from "zod";
import { 
  useTeacherTeamQuery, 
  useInviteTeamMemberMutation, 
  useRemoveTeamMemberMutation 
} from "../helpers/useTeacherTeam";
import { useAuth } from "../helpers/useAuth";
import { Form, FormItem, FormLabel, FormControl, FormMessage, useForm } from "./Form";
import {
  schema as inviteSchema,
  MAX_TEAM_MANAGERS,
  TEAM_SEAT_STATUSES,
} from "../endpoints/teacher/team/invite_POST.schema";
import { Input } from "./Input";
import { Button } from "./Button";
import { PhoneNumberInput } from "./PhoneNumberInput";
import { Avatar, AvatarFallback, AvatarImage } from "./Avatar";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { TrashIcon, UserPlus, ShieldAlert } from "lucide-react";
import styles from "./TeamManagementSection.module.css";

type BadgeVariant = "success" | "warning" | "outline";

const STATUS_BADGES: Record<string, { label: string; variant: BadgeVariant }> = {
  active: { label: "Active", variant: "success" },
  pending: { label: "Invited", variant: "warning" },
  declined: { label: "Declined", variant: "outline" },
  left: { label: "Left", variant: "outline" },
  revoked: { label: "Removed", variant: "outline" },
};

const isSeatStatus = (status: string) => (TEAM_SEAT_STATUSES as readonly string[]).includes(status);

export const TeamManagementSection = () => {
  const { authState } = useAuth();
  const { data, isLoading, error } = useTeacherTeamQuery();
  const inviteMutation = useInviteTeamMemberMutation();
  const removeMutation = useRemoveTeamMemberMutation();
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);

  const form = useForm({
    schema: inviteSchema,
    defaultValues: { displayName: "", phone: "" }
  });

  // Verify that only the actual account owner can access the team section
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole === "owner";

  if (!isOwner) {
    return (
      <div className={styles.container}>
        <div className={styles.unauthorized}>
          <ShieldAlert className={styles.unauthorizedIcon} />
          <h3>Account Owner Only</h3>
          <p>Only the primary account owner can manage team members.</p>
        </div>
      </div>
    );
  }

  const resetInvite = () => {
    setCodeSentTo(null);
    setOtpCode("");
  };

  const onSubmit = (values: z.infer<typeof inviteSchema>) => {
    const withCode = codeSentTo !== null;
    if (withCode && !/^\d{4}$/.test(otpCode)) {
      setCodeError("Enter the 4-digit code sent to their phone");
      return;
    }
    setCodeError(null);
    inviteMutation.mutate(
      { displayName: values.displayName, phone: values.phone, ...(withCode ? { otpCode } : {}) },
      {
        onSuccess: (result) => {
          if (result.status === "otp_sent") {
            setCodeSentTo(values.phone);
            setOtpCode("");
            return;
          }
          resetInvite();
          form.setValues({ displayName: "", phone: "" });
        }
      }
    );
  };

  const seatsUsed = data?.members.filter((member) => isSeatStatus(member.status)).length ?? 0;
  const isFull = seatsUsed >= MAX_TEAM_MANAGERS;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>Team Management</h2>
        <p className={styles.description}>
          Invite up to {MAX_TEAM_MANAGERS} managers to help you manage your tests, courses, and digital products.
          Managers cannot see your earnings or change your bank details, withdrawals, prize money, plan or public
          profile.
        </p>
      </div>

      <div className={styles.inviteSection}>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>Invite a Team Member</h3>
          <span className={styles.seats}>
            {seatsUsed} of {MAX_TEAM_MANAGERS} seats used
          </span>
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className={styles.form}>
            <div className={styles.formRow}>
              <FormItem name="displayName" className={styles.flexItem}>
                <FormLabel>Display Name</FormLabel>
                <FormControl>
                  <Input
                    placeholder="John Doe"
                    value={form.values.displayName}
                    disabled={codeSentTo !== null}
                    onChange={(e) => form.setValues(prev => ({ ...prev, displayName: e.target.value }))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
              <FormItem name="phone" className={styles.flexItem}>
                <FormLabel>Mobile Number</FormLabel>
                <FormControl>
                  <PhoneNumberInput
                    value={form.values.phone}
                    disabled={codeSentTo !== null}
                    onChange={(val) => form.setValues(prev => ({ ...prev, phone: val }))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
              {codeSentTo === null ? (
                <div className={styles.buttonWrapper}>
                  <Button type="submit" disabled={inviteMutation.isPending || isFull}>
                    {inviteMutation.isPending ? "Inviting..." : <><UserPlus size={16} /> Invite</>}
                  </Button>
                </div>
              ) : null}
            </div>
            {codeSentTo !== null ? (
              <div className={styles.codeStep}>
                <label className={styles.codeLabel} htmlFor="team-invite-code">
                  Code sent by SMS to +91 {codeSentTo}
                </label>
                <div className={styles.codeRow}>
                  <Input
                    id="team-invite-code"
                    className={styles.codeInput}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={4}
                    placeholder="4-digit code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    aria-invalid={codeError ? true : undefined}
                  />
                  <Button type="submit" disabled={inviteMutation.isPending}>
                    {inviteMutation.isPending ? "Checking..." : "Add manager"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={resetInvite} disabled={inviteMutation.isPending}>
                    Change number
                  </Button>
                </div>
                {codeError ? <p className={styles.codeError}>{codeError}</p> : null}
              </div>
            ) : null}
          </form>
        </Form>
        <p className={styles.hint}>
          {isFull
            ? "Your team is full. Remove a manager or cancel an invite to add someone else."
            : codeSentTo !== null
              ? "Ask them for the code. Their manager account is created once you enter it, and they sign in on the teacher login page with Mobile OTP on that number."
              : "A new number gets a 4-digit code by SMS; enter it here to create their manager account. If the number already has a Testkart teacher account, they get an invite to accept from their teacher dashboard. Student accounts cannot be added."}
        </p>
      </div>

      <div className={styles.listSection}>
        <h3 className={styles.sectionTitle}>Current Team Members</h3>
        {isLoading ? (
          <div className={styles.loadingList}>
            <Skeleton style={{ height: "4.5rem" }} />
            <Skeleton style={{ height: "4.5rem" }} />
          </div>
        ) : error ? (
          <div className={styles.errorState}>Failed to load team members.</div>
        ) : data?.members && data.members.length > 0 ? (
          <div className={styles.memberList}>
            {data.members.map((member) => {
              const badge = STATUS_BADGES[member.status] ?? STATUS_BADGES.revoked;
              return (
                <div key={member.id} className={styles.memberCard}>
                  <div className={styles.memberInfo}>
                    <Avatar>
                      {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={member.displayName} /> : null}
                      <AvatarFallback>{member.displayName.substring(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className={styles.memberDetails}>
                      <h4 className={styles.memberName}>{member.displayName}</h4>
                      <p className={styles.memberPhone}>+91 {member.invitedPhone}</p>
                    </div>
                  </div>
                  <div className={styles.memberActions}>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {isSeatStatus(member.status) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className={styles.removeButton}
                        onClick={() => removeMutation.mutate({ memberUserId: member.memberUserId })}
                        disabled={removeMutation.isPending}
                        aria-label={
                          member.status === "pending"
                            ? `Cancel the invite for ${member.displayName}`
                            : `Remove ${member.displayName}`
                        }
                      >
                        <TrashIcon size={16} />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <p>No team members invited yet.</p>
          </div>
        )}
      </div>
    </div>
  );
};