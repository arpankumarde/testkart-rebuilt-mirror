import React from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { PostLayoutForm } from "../components/PostLayoutForm";
import { TeachAppAddressPanel, TeachAppLockedPanel, TeachAppNotice, TeachAppScreen } from "../components/TeachAppScreen";

const TeacherWebsitePostLayoutPage: React.FC = () => (
  <TeachAppScreen title="Post layout" wide>
    {({ store, eligible }) => {
      if (store?.state === "suspended") return <TeachAppAddressPanel store={store} />;
      if (!eligible) return <TeachAppLockedPanel />;
      if (store) return <PostLayoutForm backTo="/teacher/website/posts" />;
      return (
        <TeachAppNotice title="Create your website first" text="Choose a name for your website, then come back to set this up.">
          <Button asChild>
            <Link to="/teacher/website">Create website</Link>
          </Button>
        </TeachAppNotice>
      );
    }}
  </TeachAppScreen>
);

export default TeacherWebsitePostLayoutPage;