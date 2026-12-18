import React from "react";
import { Example, Screens } from "@floot/examples";
import superjson from "superjson";
import { StoreThemeSection } from "./StoreThemeSection";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { EMPTY_STORE_CONTACT } from "../helpers/storePages";
import type { StoreTheme } from "../helpers/storeTheme";
import { EMPTY_STORE_TRACKING } from "../helpers/storeTracking";
import { useStoreInfo } from "../helpers/useTeacherStore";

let info: StoreInfo = {
  storeName: "Rao Classes",
  url: null,
  canChange: true,
  theme: "playful",
  contactSaved: false,
  contact: EMPTY_STORE_CONTACT,
  tracking: EMPTY_STORE_TRACKING,
  pages: [],
};

const read = (): StoreInfo => info;
const save = (request: { body?: unknown }): StoreInfo => {
  const { theme } = superjson.parse<{ theme: StoreTheme }>(String(request.body));
  info = { ...info, theme };
  return info;
};

const Loaded = () => {
  const { data } = useStoreInfo();
  return data ? <StoreThemeSection info={data} /> : null;
};

export default function Showcase() {
  return (
    <>
      <h1>StoreThemeSection</h1>
      <p>Where a teacher picks the design of their website.</p>
      <Screens title="Theme">
        <Example title="Can change" backend={{ "teacher/store/info_GET": read, "teacher/store/theme_POST": save }}>
          <Loaded />
        </Example>
        <Example title="Plan has no website">
          <StoreThemeSection info={{ ...info, theme: "classic", canChange: false }} />
        </Example>
      </Screens>
    </>
  );
}