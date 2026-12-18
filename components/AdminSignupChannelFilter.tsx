import React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./Select";
import { consoleToolbarControlClass } from "./ConsoleListToolbar";
import { SIGNUP_CHANNELS, SIGNUP_CHANNEL_LABELS, type SignupChannel } from "../helpers/signupOrigin";

const NOT_USED: Record<"student" | "teacher", SignupChannel[]> = {
  student: ["demo"],
  teacher: ["imported", "store"],
};

interface Props {
  side: "student" | "teacher";
  value: SignupChannel | undefined;
  onChange: (value: SignupChannel | undefined) => void;
}

export const AdminSignupChannelFilter = ({ side, value, onChange }: Props) => (
  <Select
    value={value ?? "all"}
    onValueChange={(next) => onChange(next === "all" ? undefined : (next as SignupChannel))}
  >
    <SelectTrigger className={consoleToolbarControlClass} aria-label="Filter by sign-up source">
      <SelectValue placeholder="All sources" />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="all">All sources</SelectItem>
      {SIGNUP_CHANNELS.filter((channel) => !NOT_USED[side].includes(channel)).map((channel) => (
        <SelectItem key={channel} value={channel}>
          {SIGNUP_CHANNEL_LABELS[channel]}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);