import React from "react";
import {render,fireEvent,cleanup,renderHook,act} from "@testing-library/react";
import {usePracticeWindow,examPopup,enterExamScreen} from "./examWindow";
import {useExamFocus} from "./usePracticeFocusGuard";
function Exam(){
 const state=useExamFocus(999,true);
 return <div ref={state.root} data-testid="exam"><input/>{state.warning?'warning':'ready'} {state.count}</div>
}
describe("Practice exam window controls",()=>{
 afterEach(()=>{cleanup();sessionStorage.removeItem("tk-focus-count-999")});
 it("requests a standalone available-screen window",()=>{
  const open=spyOn(window,"open").and.returnValue(null);
  examPopup(9);
  const flags=open.calls.mostRecent().args[2]!;
  for(const flag of ["popup=yes","toolbar=no","location=no","menubar=no","resizable=yes","width="+screen.availWidth,"height="+screen.availHeight])expect(flags).toContain(flag);
 });
 it("does not start on a blocked popup",()=>{
  spyOn(window,"open").and.returnValue(null);
  const start=jasmine.createSpy();
  const {result}=renderHook(()=>usePracticeWindow(55,()=>{}));
  act(()=>result.current.launch("start",start));
  expect(start).not.toHaveBeenCalled();
  expect(result.current.blocked).toBeTrue();
 });
 it("counts duplicate blur events once and cleans up",()=>{
  const v=render(<Exam/>);
  fireEvent(window,new window.Event("blur"));
  fireEvent(window,new window.Event("blur"));
  expect(v.getByText("warning 1")).toBeTruthy();
  v.unmount();
  expect(fireEvent.keyDown(document.body,{key:"F12"})).toBeTrue();
 });
 it("blocks clipboard events inside the exam only",()=>{
  const v=render(<Exam/>);
  const input=v.getByRole("textbox");
  for(const name of ["copy","cut","paste","contextmenu","selectstart"]){
   expect(fireEvent(input,new window.Event(name,{bubbles:true,cancelable:true}))).toBeFalse();
   expect(fireEvent(document.body,new window.Event(name,{bubbles:true,cancelable:true}))).toBeTrue();
  }
  for(const key of ["c","v","x","U","F12"])expect(fireEvent.keyDown(input,{key,ctrlKey:key!=="F12"})).toBeFalse();
  expect(fireEvent.keyDown(input,{key:"1"})).toBeTrue();
 });
 it("requests native fullscreen on the document element",async()=>{
  const el=document.documentElement;
  const previous=Object.getOwnPropertyDescriptor(el,"requestFullscreen");
  const request=jasmine.createSpy().and.resolveTo(undefined);
  Object.defineProperty(el,"requestFullscreen",{configurable:true,value:request});
  try{expect(await enterExamScreen()).toBeTrue();expect(request).toHaveBeenCalledTimes(1)}
  finally{if(previous)Object.defineProperty(el,"requestFullscreen",previous);else Reflect.deleteProperty(el,"requestFullscreen")}
 });
});