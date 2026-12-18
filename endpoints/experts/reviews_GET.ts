import {schema} from "./reviews_GET.schema";
import {expertReviewPage} from "../../helpers/expertReviewPage";
export async function handle(request:Request){
 const input=schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!input.success)return new Response("Invalid review request",{status:400});
 try{
  return new Response(JSON.stringify(await expertReviewPage(input.data.teacherId,input.data.offset)),{headers:{"Content-Type":"application/json"}});
 }catch{return new Response("Reviews unavailable",{status:500})}
}