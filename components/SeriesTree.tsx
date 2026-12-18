import React,{useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {ChevronRight,Folder,FolderOpen,FolderPlus,Pencil,Trash2,ArrowUp,ArrowDown,GripVertical} from "lucide-react";
import {seriesFolders,InputType} from "../endpoints/series-folders_POST.schema";
import s from "./SeriesTree.module.css";

export function useFolders(id:number,edit:boolean){
 return useQuery({queryKey:['seriesFolders',id,edit],queryFn:()=>seriesFolders(id,{kind:'read',edit}),retry:1,staleTime:15000});
}
export function folderPath(folders:{id:number;title:string;parentId:number|null}[],id:number){
 const path:string[]=[];
 for(let n=0;n<3;n++){
  const f=folders.find(v=>v.id===id);
  if(!f)break;
  path.unshift(f.title);
  if(!f.parentId)break;
  id=f.parentId;
 }
 return path.join(' / ');
}
type Item={id:number;title:string;isCompleted?:boolean};
export function SeriesTree<T extends Item>({id,items,edit=false,student=false,children}:{id:number;items:readonly T[];edit?:boolean;student?:boolean;children:(item:T,index:number)=>React.ReactNode}){
 const client=useQueryClient();
 const query=useFolders(id,edit);
 const folders=query.data?.folders??[];
 const storage='tk-folders-'+id+'-'+(edit?'edit':student?'student':'public');
 const catalogue=!edit&&!student;
 const [open,setOpen]=useState<number[]>([]);
 const [publicOpen,setPublicOpen]=useState<{id:number;ids:number[]}|null>(null);
 const [showAll,setShowAll]=useState<number[]>([]);
 React.useEffect(()=>{
  if(catalogue){setPublicOpen(null);setShowAll([]);return}
  try{setOpen(JSON.parse(localStorage.getItem(storage)||'[]'))}catch{setOpen([])}
 },[storage,catalogue]);
 const [search,setSearch]=useState('');
 const [selected,select]=useState<number[]>([]);
 const [dest,setDest]=useState('');
 const [drag,setDrag]=useState<number|null>(null);
 const [form,setForm]=useState<{id:number|null;rename:boolean;title:string}|null>(null);
 function expand(next:number[]){setOpen(next);try{localStorage.setItem(storage,JSON.stringify(next))}catch{}}
 const change=useMutation({mutationFn:(op:InputType['op'])=>seriesFolders(id,op),onSuccess:(data,op)=>{
  client.setQueryData(['seriesFolders',id,true],data);
  void client.invalidateQueries({queryKey:['seriesFolders',id,false]});
  if(op.kind==='move'){select([]);setDest('')}
  if((op.kind==='create'||op.kind==='move')&&op.parent){
   const ids=new Set(open);let parent:number|null=op.parent;
   while(parent&&!ids.has(parent)){ids.add(parent);parent=data.folders.find(f=>f.id===parent)?.parentId??null}
   expand([...ids]);
  }
  setForm(null);
 }});
 const map=new Map(query.data?.items.map(i=>[i.id,i.folderId]));
 const term=search.trim().toLowerCase();
 const rows=items.map((item,index)=>({item,index,parent:map.get(item.id)??null})).filter(r=>!term||r.item.title.toLowerCase().includes(term));
 const checked=selected.filter(v=>items.some(i=>i.id===v));
 const order=(a:number,b:number)=>change.mutate({kind:'order',id:a,target:b});
 const populated=new Set(rows.map(r=>r.parent));
 for(let level=0;level<2;level++)for(const f of folders)if(populated.has(f.id))populated.add(f.parentId);
 const firstFolder=folders.find(f=>f.parentId===null&&populated.has(f.id));
 const opened=catalogue?(publicOpen?.id===id?publicOpen.ids:firstFolder?[firstFolder.id]:[]):open;
 function branch(parent:number|null,depth:number):React.ReactNode{
  const siblings=folders.filter(f=>f.parentId===parent);
  const direct=rows.filter(r=>r.parent===parent);
  const limited=catalogue && parent!==null && direct.length>10;
  const expanded=parent!==null && showAll.includes(parent);
  const remaining=direct.length-10;
  return <>
   {siblings.map((f,i)=>{
    const ids=new Set([f.id]);
    for(let n=0;n<2;n++)for(const sub of folders)if(sub.parentId&&ids.has(sub.parentId))ids.add(sub.id);
    const all=rows.filter(r=>r.parent&&ids.has(r.parent));
    if(!edit&&!all.length)return null;
    const active=!!term||opened.includes(f.id);
    const toggle=()=>{
     const next=active?opened.filter(v=>v!==f.id):[...opened,f.id];
     if(catalogue)setPublicOpen({id,ids:next});else expand(next);
    };
    const done=all.filter(r=>r.item.isCompleted).length;
    return <section key={'folder'+f.id} className={edit||student?s.group:s.group+' '+s.catalogue} data-open={active}>
     <div className={s.bar} onDragOver={e=>{if(edit&&drag)e.preventDefault()}} onDrop={e=>{e.preventDefault();if(drag&&drag!==f.id&&siblings.some(v=>v.id===drag))order(drag,f.id);setDrag(null)}}>
      {edit&&<span draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',String(f.id));setDrag(f.id)}} onDragEnd={()=>setDrag(null)} title="Drag to reorder"><GripVertical size={17}/></span>}
      <button type="button" className={s.summary} aria-expanded={active} onClick={toggle}>
       <ChevronRight aria-hidden="true" className={s.arrow} size={16} style={{transform:active?'rotate(90deg)':'none'}}/>
       {edit||student?(active?<FolderOpen size={19}/>:<Folder size={19}/>):<span className={s.folderTile} aria-hidden="true">{active?<FolderOpen size={20}/>:<Folder size={20}/>}</span>}
       <strong>{f.title}</strong>
       <small>{student?done+'/'+all.length+' done · '+Math.round(done*100/all.length)+'%':all.length+(all.length===1?' test':' tests')}</small>
      </button>
      {edit&&<div className={s.tools}>
       {depth<3&&<button type="button" title="Add subfolder" onClick={()=>setForm({id:f.id,rename:false,title:''})}><FolderPlus size={17}/></button>}
       <button type="button" title="Rename folder" onClick={()=>setForm({id:f.id,rename:true,title:f.title})}><Pencil size={15}/></button>
       <button type="button" title="Move folder up" disabled={!i} onClick={()=>order(f.id,siblings[i-1].id)}><ArrowUp size={15}/></button>
       <button type="button" title="Move folder down" disabled={i===siblings.length-1} onClick={()=>order(f.id,siblings[i+1].id)}><ArrowDown size={15}/></button>
       <button type="button" title="Delete folder" onClick={()=>{if(window.confirm('Delete “'+f.title+'”? All tests and subfolders will move up one level.'))change.mutate({kind:'delete',id:f.id})}}><Trash2 size={15}/></button>
      </div>}
     </div>
     {active&&depth<=3&&<div className={s.inside}>{branch(f.id,depth+1)}{!all.length&&edit&&<small>Add tests here using Add tests, or select existing tests to move.</small>}</div>}
    </section>
   })}
   {(limited&&!expanded?direct.slice(0,10):direct).map(({item,index})=>edit&&folders.length?<div className={s.test} key={item.id}>
    <input type="checkbox" aria-label={'Select '+item.title} checked={checked.includes(item.id)} onChange={e=>select(e.target.checked?[...checked,item.id]:checked.filter(v=>v!==item.id))}/>
    <div>{children(item,index)}</div></div>:<React.Fragment key={item.id}>{children(item,index)}</React.Fragment>)}
   {limited && parent!==null && <button type="button" className={s.moreTests} aria-expanded={expanded}
    onClick={e=>{
     const button=e.currentTarget;
     setShowAll(old=>expanded?old.filter(v=>v!==parent):[...old,parent]);
     if(expanded)requestAnimationFrame(()=>button.scrollIntoView?.({block:'nearest'}));
    }}>
    {expanded?'Show less':'+'+remaining+' more '+(remaining===1?'test':'tests')}
    <ChevronRight size={16} aria-hidden="true" style={{transform:expanded?'rotate(-90deg)':'rotate(90deg)'}}/>
   </button>}
  </>;
 }
 return <>
 {edit&&<div className={s.controls}>
  <button type="button" onClick={()=>setForm({id:null,rename:false,title:''})}><FolderPlus size={17}/> New folder</button>
  {!!checked.length&&<><select aria-label="Move selected tests to" value={dest} onChange={e=>setDest(e.target.value)}><option value="" disabled>Move to…</option><option value="0">Series root</option>{folders.map(f=><option key={f.id} value={f.id}>{folderPath(folders,f.id)}</option>)}</select>
  <button type="button" disabled={!dest||change.isPending} onClick={()=>change.mutate({kind:'move',ids:checked,parent:Number(dest)||null})}>Move {checked.length}</button><button type="button" onClick={()=>select([])}>Clear</button></>}
 </div>}
 {form&&<form className={s.controls} onSubmit={e=>{e.preventDefault();if(form.title.trim()&&!change.isPending)change.mutate(form.rename&&form.id?{kind:'rename',id:form.id,title:form.title}:{kind:'create',parent:form.id,title:form.title})}}>
 <label>{form.rename?'Rename folder':form.id?'New folder in '+folderPath(folders,form.id):'New main folder'} <input autoFocus required maxLength={100} placeholder="Folder name" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
 <button disabled={change.isPending||!form.title.trim()}>Save</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></form>}
 {student&&<input className={s.search} type="search" placeholder="Search tests across folders" aria-label="Search tests" value={search} onChange={e=>setSearch(e.target.value)}/>}
 {query.isError&&<button type="button" onClick={()=>void query.refetch()}>Retry loading folders</button>}
 {change.isError&&<p role="alert">{change.error.message}</p>}
 {term&&!rows.length&&<p>No matching tests.</p>}
 {branch(null,1)}
 </>;
}