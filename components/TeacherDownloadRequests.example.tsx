import { Example, Screens } from "@floot/examples";
import superjson from "superjson";
import { TeacherDownloadRequests } from "./TeacherDownloadRequests";
import type { OutputType, TeacherDownloadRequest } from "../endpoints/teacher/download-requests_GET.schema";

const ask = (id: number, productId: number, productTitle: string, studentName: string, message: string | null = null): TeacherDownloadRequest => ({
  id,
  productId,
  productTitle,
  studentName,
  message,
  status: "pending",
  createdAt: new Date("2026-12-25T10:00:00Z"),
});

const POLICE = "UP Police Constable - Full Length Practice Set 1 (150 MCQs with Solutions)";
const ECONOMY = "State PCS Economy Notes Hindi Handwritten Topper Notes";
const BPSC = "BPSC 72nd Prelims Full Length Mock Test 3";

const all = [
  ask(1, 1, POLICE, "Asha Verma"),
  ask(2, 2, ECONOMY, "Ravi Kumar", "I want to print this for revision."),
  ask(3, 1, POLICE, "Asha Verma"),
  ask(4, 3, BPSC, "Neha Singh", "Power cuts are common here, please allow downloads."),
  ask(5, 3, BPSC, "Imran Ali"),
  ask(6, 3, BPSC, "Pooja Das", "Need a hard copy."),
  ask(7, 3, BPSC, "Karan Mehta"),
  ask(8, 3, BPSC, "Divya Rao"),
];

let waiting = all;

const list = (): OutputType => ({ requests: waiting });
const decide = (request: { body?: unknown }) => {
  const { productId } = superjson.parse<{ productId: number }>(String(request.body));
  waiting = waiting.filter((r) => r.productId !== productId);
  return { success: true };
};

export default function Showcase() {
  return (
    <>
      <h1>TeacherDownloadRequests</h1>
      <p>Pending download requests, one row per note. One answer settles every request for that note.</p>
      <Screens title="Download requests">
        <Example
          title="Several students per note"
          backend={{ "teacher/download-requests_GET": list, "teacher/download-requests/decide_POST": decide }}
        >
          <TeacherDownloadRequests />
        </Example>
      </Screens>
    </>
  );
}