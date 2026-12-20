import React from "react";
import { Navigate, useParams } from "react-router-dom";

/** Posts moved to /teacher/website/posts. This keeps saved links working. */
const TeacherBlogPostPage: React.FC = () => {
  const { postId = "" } = useParams<{ postId: string }>();
  return <Navigate to={`/teacher/website/posts/${encodeURIComponent(postId)}`} replace />;
};

export default TeacherBlogPostPage;