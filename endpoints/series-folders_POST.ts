import { db } from "../helpers/db";
import {getServerUserSession} from "../helpers/getServerUserSession";
import {schema} from "./series-folders_POST.schema";
export async function handle(request:Request){
 const input=schema.safeParse(await request.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const {packageId,op}=input.data;
 const edit=op.kind!=='read'||op.edit;
 const session=edit?await getServerUserSession(request).catch(()=>null):null;
 if(edit&&(!session||!['admin','teacher'].includes(session.user.role)))return new Response(null,{status:403});
 try{
 return await db.transaction().execute(async t=>{
 let query=t.selectFrom('mockTests').select(['teacherId','isPublished']).where('id','=',packageId).where('deletedAt','is',null);
 if(op.kind!=='read')query=query.forUpdate();
 const pack=await query.executeTakeFirst();
 if(!pack|| (edit?pack.teacherId!==session?.effectiveTeacherId:!pack.isPublished))return new Response(null,{status:403});
 const read=()=>t.selectFrom('seriesFolders').selectAll().where('packageId','=',packageId).orderBy('position').orderBy('id').execute();
 const folders=await read();
 function find(id:number){
  const f=folders.find(v=>v.id===id);
  if(!f)throw Error('Invalid folder');
  return f;
 }
 if(op.kind==='create'){
  let depth=1;
  for(let i=op.parent;i!==null;i=find(i).parentId)if(++depth>3)throw Error('Too deep');
  await t.insertInto('seriesFolders').values({packageId,title:op.title,parentId:op.parent,position:(folders.at(-1)?.position??0)+1}).execute();
 }else if(op.kind==='move'){
  if(op.parent!==null)find(op.parent);
  const rows=await t.updateTable('mockTestItems').set({folderId:op.parent}).where('packageId','=',packageId).where('deletedAt','is',null).where('id','in',op.ids).returning('id').execute();
  if(rows.length!==op.ids.length)throw Error('Invalid tests');
 }else if(op.kind==='delete'){
  const {parentId}=find(op.id);
  await t.updateTable('mockTestItems').set({folderId:parentId}).where('packageId','=',packageId).where('folderId','=',op.id).execute();
  await t.updateTable('seriesFolders').set({parentId}).where('packageId','=',packageId).where('parentId','=',op.id).execute();
  await t.deleteFrom('seriesFolders').where('id','=',op.id).execute();
 }else if(op.kind==='rename'){
  await t.updateTable('seriesFolders').set({title:op.title}).where('id','=',find(op.id).id).execute();
 }else if(op.kind==='order'){
  const a=find(op.id), b=find(op.target);
  if(a.parentId!==b.parentId)throw Error('Different levels');
  const ordered=folders.filter(f=>f.parentId===a.parentId);
  const index=ordered.indexOf(b);
  ordered.splice(ordered.indexOf(a),1);
  ordered.splice(index,0,a);
  for(const [position,f] of ordered.entries())if(position!==f.position)await t.updateTable('seriesFolders').set({position}).where('id','=',f.id).execute();
 }
 const latest=op.kind==='read'?folders:await read();
 const items=latest.length?await t.selectFrom('mockTestItems').select(['id','folderId']).where('packageId','=',packageId).where('deletedAt','is',null).where('folderId','is not',null).execute():[];
 const used=new Set(items.map(i=>i.folderId));
 for(let n=0;n<3;n++)for(const f of latest)if(used.has(f.id))used.add(f.parentId);
 return Response.json({folders:latest.filter(f=>edit||used.has(f.id)),items},{headers:{'Cache-Control':'private, no-store'}});
 });
 }catch{return new Response(null,{status:400})}
}