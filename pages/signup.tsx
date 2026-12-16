import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { OAuthButtonGroup } from "../components/OAuthButtonGroup";
import { MobileOTPSignupForm } from "../components/MobileOTPSignupForm";
import { EmailOTPSignupForm } from "../components/EmailOTPSignupForm";
import { Button } from "../components/Button";
import { validateRedirectPath } from "../helpers/validateRedirectPath";
import { BrandFavicons } from "../helpers/BrandFavicons";
import styles from "./signup.module.css";

const SignupPage: React.FC = () => {
  const [otpMethod, setOtpMethod] = React.useState<"mobile" | "email">("mobile");
  const [searchParams] = useSearchParams();
  const redirectTo = validateRedirectPath(searchParams.get("redirectTo"));

  return (
    <>
      <Helmet>
        <title>Create a Student Account | Testkart</title>
        <meta
          name="description"
          content="Create a Testkart student account to access exam preparation resources, mock tests, courses and study notes."
        />
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <BrandFavicons />
      <div className={styles.pageContainer}>
        <div className={`${styles.formCard} tk-flow`}>
          <div className={styles.header}>
            
            <h2 className={styles.title}>Create Student Account</h2>
            <p className={styles.subtitle}>
              Sign up with Google, mobile number, or email
            </p>
          </div>

          <OAuthButtonGroup role="student" redirectTo={redirectTo ?? undefined} />

          <div className={styles.separator}>
            <div className={styles.separatorLine}></div>
            <span className={styles.separatorText}>OR</span>
            <div className={styles.separatorLine}></div>
          </div>

          <div className={styles.otpToggle}>
            <button
              className={`${styles.otpToggleButton} ${otpMethod === "mobile" ? styles.otpToggleButtonActive : ""}`}
              onClick={() => setOtpMethod("mobile")}
              type="button"
            >
              Mobile OTP
            </button>
            <button
              className={`${styles.otpToggleButton} ${otpMethod === "email" ? styles.otpToggleButtonActive : ""}`}
              onClick={() => setOtpMethod("email")}
              type="button"
            >
              Email OTP
            </button>
          </div>

          {otpMethod === "mobile" ? (
            <MobileOTPSignupForm 
              role="student" 
              redirectPath={redirectTo || "/student/dashboard"}
            />
          ) : (
            <EmailOTPSignupForm 
              role="student" 
              redirectPath={redirectTo || "/student/dashboard"}
            />
          )}

          <div className={styles.footerLinks}>
            <p>
              Already have an account?{" "}
              <Link to={`/login${redirectTo ? `?redirectTo=${encodeURIComponent(redirectTo)}` : ""}`} className={styles.link}>
                Login
              </Link>
            </p>
          </div>

          <div className={styles.teacherSection}>
            <p className={styles.teacherText}>Are you a Teacher/Coaching/School/College?</p>
            <Button variant="outline" asChild className={styles.teacherButton}>
              <Link to="/teacher/signup">Sign up as Educator</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};

export default SignupPage;