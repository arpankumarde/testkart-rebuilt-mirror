import React from "react";
import { renderToString } from "react-dom/server";
import { Helmet } from "react-helmet";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./useAuth";
import { AdminAuthProvider } from "./useAdminAuth";
import { StudentRoute, TeacherRoute, AuthenticatedRoute } from "../components/ProtectedRoute";
import { UnauthenticatedRoute } from "../components/UnauthenticatedRoute";
import { AdminProtectedRoute } from "../components/AdminProtectedRoute";

const serverHead = (path: string, tree: React.ReactNode, admin = false) => {
  spyOn(globalThis, "fetch").and.returnValue(new Promise(() => {}));
  (Helmet as unknown as { canUseDOM: boolean }).canUseDOM = false;
  const client = new QueryClient();
  const body = renderToString(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        {admin ? <AdminAuthProvider>{tree}</AdminAuthProvider> : <AuthProvider>{tree}</AuthProvider>}
      </MemoryRouter>
    </QueryClientProvider>
  );
  const head = Helmet.renderStatic();
  return { body, meta: head.meta.toString() };
};

const Page = () => (
  <>
    <Helmet>
      <title>Page title</title>
    </Helmet>
    <h1>secret page</h1>
  </>
);

describe("route guards render noindex in server HTML", () => {
  it("control: an unguarded page carries no noindex", () => {
    const r = serverHead("/exams", <Page />);
    expect(r.meta).not.toContain("noindex");
    expect(r.body).toContain("secret page");
  });
  it("StudentRoute while the session loads", () => {
    const r = serverHead("/student/dashboard", <StudentRoute><Page /></StudentRoute>);
    expect(r.meta).toContain('content="noindex, nofollow"');
    expect(r.body).not.toContain("secret page");
  });
  it("TeacherRoute while the session loads", () => {
    const r = serverHead("/teacher/dashboard", <TeacherRoute><Page /></TeacherRoute>);
    expect(r.meta).toContain('content="noindex, nofollow"');
  });
  it("AuthenticatedRoute (cart) while the session loads", () => {
    const r = serverHead("/cart", <AuthenticatedRoute><Page /></AuthenticatedRoute>);
    expect(r.meta).toContain('content="noindex, nofollow"');
  });
  it("UnauthenticatedRoute (signup) while the session loads", () => {
    const r = serverHead("/signup", <UnauthenticatedRoute><Page /></UnauthenticatedRoute>);
    expect(r.meta).toContain('content="noindex, nofollow"');
  });
  it("AdminProtectedRoute while the session loads", () => {
    const r = serverHead("/admin/dashboard", <AdminProtectedRoute><Page /></AdminProtectedRoute>, true);
    expect(r.meta).toContain('content="noindex, nofollow"');
  });
});
