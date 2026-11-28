import React from "react";
import { Helmet } from "react-helmet";

/**
 * noindex for signed-in and auth-only pages. Rendered by the route guards on every branch, so it
 * reaches the server HTML too: there the session is still loading and the page's own head never mounts.
 */
export const PrivatePageRobots: React.FC = () => (
  <Helmet>
    <meta name="robots" content="noindex, nofollow" />
  </Helmet>
);