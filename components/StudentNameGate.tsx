import React from "react";
import { useLocation } from "react-router-dom";
import { RequiredNameDialog } from "./RequiredNameDialog";
import { useStudentNameRequired } from "../helpers/useStudentNameRequired";
import { useCheckoutSignInActive } from "../helpers/checkoutSignInState";

/**
 * Pages where the name popup waits: a test in progress (the results page is
 * not exempt) and the sign-in pages, where the login form asks for the name
 * itself.
 */
const isExemptPath = (pathname: string) =>
  /^\/portal\/[^/]+\/?$/.test(pathname) ||
  pathname.startsWith("/live-portal/") ||
  /^\/(login|signup|login-link|claim-account)(\/|$)/.test(pathname);

/**
 * Site-wide: a signed-in student still on a generated `User_<id>` name gets the
 * blocking RequiredNameDialog on every web page, not only the dashboard. The
 * student dashboard layout additionally holds back its page content until the
 * name is set. It waits while a checkout that started signed out is under way:
 * that checkout asks for the name together with the state.
 */
export const StudentNameGate: React.FC = () => {
  const nameRequired = useStudentNameRequired();
  const checkoutActive = useCheckoutSignInActive();
  const { pathname } = useLocation();
  if (!nameRequired || checkoutActive || isExemptPath(pathname)) return null;
  return <RequiredNameDialog />;
};
