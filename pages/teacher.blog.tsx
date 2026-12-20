import React from "react";
import { Navigate } from "react-router-dom";

/** Posts moved to /teacher/website/posts. This keeps saved links working. */
const TeacherBlogPage: React.FC = () => <Navigate to="/teacher/website/posts" replace />;

export default TeacherBlogPage;