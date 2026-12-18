import { Link } from "react-router-dom";
import { getMatchAnswerRows } from "../helpers/testScoringLogic";
import type { SavedQuestion } from "../endpoints/student/saved-questions_POST.schema";
import React,{useState} from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet";
import { Button } from "../components/Button";
import { useSavedCollection } from "../components/SaveQuestion";
import { MathMLContent } from "../components/MathMLContent";
import { QuestionRenderer } from "../components/QuestionRenderer";
import { savedQuestions } from "../endpoints/student/saved-questions_POST.schema";
import styles from "./student.saved-questions.module.css";

function CorrectAnswer({q}:{q:SavedQuestion}){
 const missing="Answer unavailable";
 if(q.questionType==="numerical")return <div>{q.numericalAnswer??missing}</div>;
 if(q.questionType==="match_the_following"){
   const pairs=getMatchAnswerRows(q.matchData,null).filter(r=>r.correctRightIndex!==null);
   return pairs.length?<>{pairs.map(r=><div key={r.leftIndex}><MathMLContent inline html={r.leftText}/> → <MathMLContent inline html={r.correctText??""}/></div>)}</>:<div>{missing}</div>;
 }
 const options:Record<string,string|null|undefined>={A:q.optionA,B:q.optionB,C:q.optionC,D:q.optionD,E:q.optionE};
 const keys=q.questionType==="multiple_correct_mcq"&&q.correctOptions?.length?q.correctOptions:q.correctOption?[q.correctOption]:[];
 return keys.length?<>{keys.map(k=><div key={k}><b>{k}</b>{options[k]&&<> · <MathMLContent inline html={options[k]??""}/></>}</div>)}</>:<div>{missing}</div>;
}

export default function SavedQuestions(){
 const [exam,setExam]=useState("");
 const [page,setPage]=useState(0);
 const {key,uid,change}=useSavedCollection();
 const list=useQuery({queryKey:[...key,"list",exam,page],queryFn:()=>savedQuestions({action:"list",exam,page}),enabled:!!uid,retry:1});
 const data=list.data;
 React.useEffect(()=>{
  if(data&&!data.rows.length){
   if(page>0)setPage(page-1);
   else if(exam)setExam("");
  }
 },[data,exam,page]);
 return <main className={styles.folder}>
 <Link to="/student/tests">← Mock tests</Link>
 <Helmet><title>Saved Questions | Testkart</title><meta name="robots" content="noindex"/></Helmet>
 <div className={styles.row}><h1>Saved Questions</h1>
 <select aria-label="Filter by exam" value={exam} onChange={e=>{setExam(e.target.value);setPage(0)}}>
 <option value="">All exams</option>{(data?.exams??(exam?[exam]:[])).map(e=><option key={e}>{e}</option>)}</select></div>
 <p>Live test questions appear after submissions close. You need access to the original test to view a question.</p>
 {list.isLoading && <p role="status">Loading saved questions…</p>}
 {list.isError && <Button onClick={()=>void list.refetch()}>Retry loading questions</Button>}
 {change.isError && <p role="alert">Couldn’t remove the question. Please try again.</p>}
 {data && !data.rows.length && <article>Choose <strong>Save Question</strong> during a test to collect questions here.</article>}
 {data?.rows.map(q=><article key={q.id}>
 <div className={styles.row}><span className={styles.tag}>{q.exam}</span>
 <Button size="sm" variant="ghost" disabled={change.isPending} onClick={()=>change.mutate({id:q.id,saved:false})}>Remove</Button></div>
 <p>{q.series} · {q.paper}</p>
 {q.paragraphText && q.questionType!=="comprehension" && <MathMLContent html={q.paragraphText}/>}
 <MathMLContent html={q.questionText}/>
 <fieldset disabled className={styles.options}><QuestionRenderer question={q} answer={undefined} onAnswerChange={()=>{}}/></fieldset>
 <div className={styles.solution}>
   <strong>Correct answer</strong>
   <CorrectAnswer q={q}/>
   <strong>Explanation</strong>
   {q.explanation?.trim()?<MathMLContent html={q.explanation}/>:<div>No explanation was provided for this question.</div>}
 </div>
 </article>)}
 {data && (page>0||data.more) && <nav className={styles.row}><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>Page {page+1}<Button disabled={!data.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}
 </main>;
}