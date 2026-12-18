import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import { AlertCircle, UserCheck } from "lucide-react";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { useAuth } from "../helpers/useAuth";
import { announceSessionChange } from "../helpers/sessionSync";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import { BrandFavicons } from "../helpers/BrandFavicons";
import { postClaimAccountInspect, OutputType as InspectResult } from "../endpoints/auth/claim-account/inspect_POST.schema";
import { postClaimAccountRedeem } from "../endpoints/auth/claim-account/redeem_POST.schema";
import styles from "./claim-account.module.css";

type State =
  | { type: "checking" }
  | { type: "ready"; account: Extract<InspectResult, { valid: true }> }
  | { type: "refused"; message: string };

const readTokenOnce = (() => {
  let token: string | null = null;
  return () => {
    if (token === null && typeof window !== "undefined") {
      token = window.location.hash.replace(/^#/, "");
      if (token) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    return token ?? "";
  };
})();

/*
 * Opened from the claim email for an imported account (/claim-account#<token>). The token is cleared from
 * the address bar on load, and claiming needs a click, so a mail scanner opening the link changes nothing.
 */
const ClaimAccountPage: React.FC = () => {
  const { authState } = useAuth();
  const [token] = useState(readTokenOnce);
  const [state, setState] = useState<State>({ type: "checking" });
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState({ type: "refused", message: "This link is incomplete. Open the full link from the email." });
      return;
    }
    let cancelled = false;
    postClaimAccountInspect({ token })
      .then((result) => {
        if (cancelled) return;
        setState(result.valid ? { type: "ready", account: result } : { type: "refused", message: result.message });
      })
      .catch((err) => {
        if (!cancelled) setState({ type: "refused", message: parseErrorMessage(err) || "Could not check this link." });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const claim = async () => {
    setClaiming(true);
    setError(null);
    try {
      const { user } = await postClaimAccountRedeem({ token });
      announceSessionChange();
      window.location.replace(user.mobileNumber && !user.mobileVerified ? "/verify-mobile" : "/student/dashboard");
    } catch (err) {
      setError(parseErrorMessage(err) || "Could not claim the account. Try again.");
      setClaiming(false);
    }
  };

  const signedInAs = authState.type === "authenticated" ? authState.user.displayName : null;

  return (
    <>
      <Helmet>
        <title>Claim your account | Testkart</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      <BrandFavicons />
      <div className={styles.page}>
        <div className={styles.card}>
          {state.type === "checking" && (
            <div className={styles.body} aria-busy="true">
              <Skeleton style={{ height: "2rem", width: "70%", margin: "0 auto" }} />
              <Skeleton style={{ height: "5rem", width: "100%" }} />
              <Skeleton style={{ height: "2.75rem", width: "100%" }} />
            </div>
          )}

          {state.type === "refused" && (
            <div className={styles.body}>
              <span className={`${styles.icon} ${styles.iconError}`} aria-hidden="true">
                <AlertCircle size={24} />
              </span>
              <h1 className={styles.title}>This link does not work</h1>
              <p className={styles.text}>{state.message}</p>
              <Button asChild variant="outline" className={styles.action}>
                <Link to="/login">Go to the sign-in page</Link>
              </Button>
            </div>
          )}

          {state.type === "ready" && (
            <div className={styles.body}>
              <span className={styles.icon} aria-hidden="true">
                <UserCheck size={24} />
              </span>
              <h1 className={styles.title}>Claim your account</h1>
              <dl className={styles.details}>
                {!/^User_\d+$/.test(state.account.displayName) && (
                  <div>
                    <dt>Name</dt>
                    <dd>{state.account.displayName}</dd>
                  </div>
                )}
                <div>
                  <dt>Email</dt>
                  <dd>{state.account.email}</dd>
                </div>
                {state.account.mobile && (
                  <div>
                    <dt>Mobile</dt>
                    <dd>{state.account.mobile}</dd>
                  </div>
                )}
              </dl>
              {signedInAs && (
                <p className={styles.notice}>
                  This browser is signed in as {signedInAs}. Claiming signs it in to the account above instead.
                </p>
              )}
              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}
              <Button variant="primary" className={styles.action} onClick={claim} disabled={claiming}>
                {claiming ? "Claiming..." : "Claim and sign in"}
              </Button>
              <p className={styles.small}>Not you? Close this page.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ClaimAccountPage;