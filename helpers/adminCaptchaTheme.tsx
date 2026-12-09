/** Matches the Turnstile widget to the admin panel's own light or dark theme (a .dark class on html). */
export const adminCaptchaTheme = (): "light" | "dark" =>
  typeof document !== "undefined" && document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
