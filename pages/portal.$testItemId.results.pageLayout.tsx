import { StudentRoute } from "../components/ProtectedRoute";

// This page should be distraction-free, similar to the test-taking interface.
// No shared layout components like sidebars or complex headers are needed.
// StudentRoute only gates sign-in (guests go to /login and come back here); it adds no layout.
export default [StudentRoute];