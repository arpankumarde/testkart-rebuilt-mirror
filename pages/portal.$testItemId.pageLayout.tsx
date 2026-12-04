import { StudentRoute } from "../components/ProtectedRoute";

// Sign-in only, no layout: guests go to /login and come back here (every attempt endpoint needs a student session).
export default [StudentRoute];