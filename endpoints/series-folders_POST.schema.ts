import {z} from 'zod';
const id=z.number().int().positive();
const title=z.string().trim().min(1).max(100);
export const schema=z.object({packageId:id,op:z.discriminatedUnion('kind',[
 z.object({kind:z.literal('read'),edit:z.boolean()}),
 z.object({kind:z.literal('create'),parent:id.nullable(),title}),
 z.object({kind:z.literal('rename'),id,title}),
 z.object({kind:z.literal('delete'),id}),
 z.object({kind:z.literal('order'),id,target:id}),
 z.object({kind:z.literal('move'),ids:z.array(id).min(1),parent:id.nullable()})
])});
export type InputType=z.infer<typeof schema>;
export type Folder={id:number;title:string;parentId:number|null};
export type OutputType={folders:Folder[];items:{id:number;folderId:number|null}[]};
export async function seriesFolders(packageId:number,op:InputType['op']):Promise<OutputType>{
 const r=await fetch('/_api/series-folders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({packageId,op})});
 if(!r.ok)throw new Error('Could not update folders. Refresh and try again.');
 return r.json();
}