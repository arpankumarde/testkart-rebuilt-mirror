// Global context providers for the entire application
// Note: This file exports a named export GlobalContextProviders (no default export)
import { ReactNode } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "./Tooltip";
import { SonnerToaster } from "./SonnerToaster";
import { ScrollToTop } from "./ScrollToTop";
import { AuthProvider } from "../helpers/useAuth";
import { reportAuthFailure } from "../helpers/sessionSync";
import { ImpersonationBanner } from "./ImpersonationBanner";
import { SiteNoticeStrip } from "./SiteNoticeStrip";
import { AutoRenewalChecker } from "./AutoRenewalChecker";
import { ScriptInjector } from "./ScriptInjector";
import { BookDemoPopup } from "./BookDemoPopup";
import { BookDemoDialogProvider } from "../helpers/useBookDemoDialog";
import { PurchaseDetailsGateProvider } from "./PurchaseDetailsGate";
import { CheckoutSignInProvider } from "./CheckoutSignIn";
import { LiveBookingVerificationGateProvider } from "./LiveBookingVerificationGate";
import { StudentNameGate } from "./StudentNameGate";
import { restoreThemeMode } from "../helpers/themeMode";
import { installLanguageVideoTabs } from "../helpers/languageVideo";
import { chunkLoadRecovery } from "../helpers/chunkLoadRecovery";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { installClientContextCookie } from "../helpers/clientContextCookie";
import { installVisitorTracking } from "../helpers/installVisitorTracking";
import { HubPreloader } from "./HubPreloader";

// Module scope so the saved theme lands before the first client render on every route.
restoreThemeMode();

// Device and first-touch source for orders placed from this browser (helpers/orderClientInfo).
installClientContextCookie();

// Lasting visitor id and first/last traffic source for the autopilot's funnel and order attribution.
installVisitorTracking();

// A page script that 404s after a publish reloads once to pick up the current index.html.
chunkLoadRecovery.install();

// Language tabs on videos in editor content work on every route, including server-rendered pages.
installLanguageVideoTabs();

// A "not authenticated" failure on any query or mutation makes AuthProvider recheck the session.
const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportAuthFailure }),
  mutationCache: new MutationCache({ onError: reportAuthFailure }),
  defaultOptions: {
    queries: {
      staleTime: 30 * 60 * 1000, // 30 minutes
      refetchOnMount: false,
      refetchOnWindowFocus: false,
    },
  },
});

export const GlobalContextProviders = ({
  children,
}: {
  children: ReactNode;
}) => {
  return (
    <QueryClientProvider client={queryClient}>
      <ScrollToTop />
      {/* Warms the homepage and catalogue hubs so in-app navigation to them needs no request. */}
      <HubPreloader />
      <SiteNoticeStrip />
      <AuthProvider>
        <ImpersonationBanner />
        <AutoRenewalChecker />
        <ScriptInjector />
        <TooltipProvider>
          {/* Wraps children so BookDemoButtons inside pages share the one dialog. */}
          <BookDemoDialogProvider>
            {/* Asks a student for a missing name or billing state before any paid checkout. */}
            <PurchaseDetailsGateProvider>
              {/* Signs a visitor in by OTP when they press Pay, without leaving the page. */}
              <CheckoutSignInProvider>
                {/* Verifies a student's email and mobile before any live class booking. */}
                <LiveBookingVerificationGateProvider>
                  <RouteErrorBoundary>{children}</RouteErrorBoundary>
                </LiveBookingVerificationGateProvider>
              </CheckoutSignInProvider>
            </PurchaseDetailsGateProvider>
            <BookDemoPopup />
          </BookDemoDialogProvider>
          {/* Blocks every web page for a student still on a generated User_ name. */}
          <StudentNameGate />
          <SonnerToaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};
