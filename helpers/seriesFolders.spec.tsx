import React from 'react';
import {render,fireEvent,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {SeriesTree,folderPath} from '../components/SeriesTree';
import {schema} from '../endpoints/series-folders_POST.schema';
const folders=[{id:1,parentId:null,title:'Physics'},{id:2,parentId:1,title:'Mechanics'},{id:3,parentId:2,title:'Motion'},{id:4,parentId:null,title:'Empty'}];
const items=[{id:20,title:'Speed',isCompleted:true},{id:21,title:'Waves',isCompleted:false},{id:22,title:'Full paper',isCompleted:false}];
function show(student:boolean,flat=false){
 const client=new QueryClient();
 client.setQueryData(['seriesFolders',99,false],{folders:flat?[]:folders,items:flat?[]:[{id:20,folderId:3},{id:21,folderId:1}]});
 return render(<QueryClientProvider client={client}><SeriesTree id={99} student={student} items={items}>{v=><span>{v.title}</span>}</SeriesTree></QueryClientProvider>);
}
describe('Test series folders',()=>{
 afterEach(()=>{cleanup();localStorage.clear()});
 it('preserves flat series',()=>{const view=show(false,true);expect(view.getByText('Speed')).toBeTruthy();expect(view.getByText('Full paper')).toBeTruthy()});
 it('hides empty branches and keeps direct tests',()=>{
 const view=show(false);expect(view.queryByText('Empty')).toBeNull();expect(view.queryByText('Speed')).toBeNull();
 expect(view.getByText('Full paper')).toBeTruthy();
 expect(view.getByText('Waves')).toBeTruthy();expect(view.getByText('Mechanics')).toBeTruthy();
 });
 it('opens only the first visible folder and limits public tests independently',()=>{
  const client=new QueryClient();
  const papers=Array.from({length:39},(_,id)=>({id,title:'Paper '+id}));
  client.setQueryData(['seriesFolders',99,false],{folders:[folders[3],folders[0],folders[1],{id:5,title:'More',parentId:null}],items:papers.map(({id})=>({id,folderId:id<18?1:id<29?2:5}))});
  localStorage.setItem('tk-folders-99-public','[5]');
  const v=render(<QueryClientProvider client={client}><SeriesTree id={99} items={papers}>{i=><span>{i.title}</span>}</SeriesTree></QueryClientProvider>);
  expect(v.getByText('Paper 9')).toBeTruthy();
  expect(v.queryByText('Paper 10')).toBeNull();
  expect(v.queryByText('Paper 29')).toBeNull();
  expect(v.getByText('29 tests')).toBeTruthy();
  fireEvent.click(v.getByText('+8 more tests'));
  expect(v.getByText('Paper 17')).toBeTruthy();
  fireEvent.click(v.getByText('Show less'));
  expect(v.queryByText('Paper 17')).toBeNull();
  fireEvent.click(v.getByText('Mechanics'));
  fireEvent.click(v.getByText('+1 more test'));
  expect(v.getByText('Paper 28')).toBeTruthy();
  fireEvent.click(v.getByText('More'));
  expect(v.getByText('Paper 38')).toBeTruthy();
  expect(v.getByText('+8 more tests')).toBeTruthy();
 });
 it('counts nested progress and searches through closed folders',()=>{
 const view=show(true);expect(view.getByText('1/2 done · 50%')).toBeTruthy();
 fireEvent.change(view.getByRole('searchbox'),{target:{value:'speed'}});
 expect(view.getByText('Speed')).toBeTruthy();expect(view.queryByText('Waves')).toBeNull();
 });
 it('labels nested destinations',()=>expect(folderPath(folders,3)).toBe('Physics / Mechanics / Motion'));
 it('rejects blank names',()=>expect(schema.safeParse({packageId:1,op:{kind:'create',title:' ',parent:null}}).success).toBeFalse());
});