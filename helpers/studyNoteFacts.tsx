import { FileText, GraduationCap, Layers } from "lucide-react";
import type { ExpertResourceFact } from "../components/ExpertResourceCard";

interface StudyNoteFactSource {
  examName?: string | null;
  pageCount?: number | string | null;
  fileCount: number;
}

/** The facts row of a study notes ExpertResourceCard: exam, then pages (or files when there is no page count). */
export const studyNoteFacts = (product: StudyNoteFactSource): ExpertResourceFact[] => {
  const facts: ExpertResourceFact[] = [];
  if (product.examName) facts.push({ key: "exam", Icon: GraduationCap, text: product.examName });
  const pages = Number(product.pageCount) || 0;
  if (pages > 0) {
    facts.push({ key: "pages", Icon: FileText, text: `${pages.toLocaleString("en-IN")} ${pages === 1 ? "page" : "pages"}` });
  } else if (product.fileCount > 1) {
    facts.push({ key: "files", Icon: Layers, text: `${product.fileCount} files` });
  }
  return facts;
};
