import superjson from "superjson";
import type { DownloadRequestStatus } from "../../helpers/downloadRequests";

export type TeacherDownloadRequest = {
  id: number;
  studentName: string;
  productId: number;
  productTitle: string;
  message: string | null;
  status: DownloadRequestStatus;
  createdAt: Date;
};

export type OutputType = { requests: TeacherDownloadRequest[] };

export const getTeacherDownloadRequests = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/download-requests`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};