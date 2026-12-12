/** The existing native viewer may read historical PDFs until a teacher explicitly sets a policy. */
export function exposeCoursePdfOriginal(allowDownload: boolean | null, isBearer: boolean, isPreview = false): boolean {
  return isBearer && (isPreview ? allowDownload === null : allowDownload !== false);
}

/** Only a student with already-verified enrollment can request an explicit PDF download. */
export function canDownloadCoursePdf(allowDownload: boolean | null | undefined, role: string | null | undefined): boolean {
  return role === "student" && allowDownload === true;
}
