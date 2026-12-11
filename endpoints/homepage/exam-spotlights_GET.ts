import superjson from "superjson";
import { fetchHomepageExamSpotlightsServer } from "../../helpers/fetchHomepageExamSpotlightsServer";
export async function handle():Promise<Response>{
 try {
  return new Response(superjson.stringify({exams:await fetchHomepageExamSpotlightsServer()}),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=60"}});
 } catch(error) {
  console.error("Homepage exam spotlights",error);
  return new Response(superjson.stringify({error:"Unable to load exam spotlights"}),{status:500});
 }
}