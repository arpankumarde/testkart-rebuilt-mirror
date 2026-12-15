import { z } from "zod";
import superjson from "superjson";
export const schema = z.object({afterId:z.number().int().min(0).default(0)});
export type InputType = z.input<typeof schema>;
export type OutputType = {scanned:number;updated:number;nextAfterId:number};
export const postRefreshAssetSizes = async (input: InputType): Promise<OutputType> => {
  const response = await fetch("/_api/teacher/assets/refresh-sizes",{method:"POST",headers:{"Content-Type":"application/json"},body:superjson.stringify(schema.parse(input))});
  const data = superjson.parse<OutputType & {error?:string}>(await response.text());
  if (!response.ok) throw new Error(data.error ?? "Could not check file sizes.");
  return data;
};
