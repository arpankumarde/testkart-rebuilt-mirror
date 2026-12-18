import { renderHook, act } from "@testing-library/react";
import { useTestTab } from "./useTestTab";
describe("test tab transfer", () => {
  const key = "testkart:open-test:42";
  afterEach(() => sessionStorage.removeItem(key));
  it("resumes the matching attempt once", () => {
    sessionStorage.setItem(key, "17|" + (Date.now()+60000));
    const resume = jasmine.createSpy();
    const hook = renderHook(() => useTestTab(42,null,17,resume,async()=>true,()=>{},false));
    hook.rerender();
    expect(resume).toHaveBeenCalledOnceWith(17);
    expect(hook.result.current.dedicated).toBeTrue();
    hook.unmount();
  });
  it("ignores a different attempt", () => {
    sessionStorage.setItem(key, "18|" + (Date.now()+60000));
    const resume = jasmine.createSpy();
    const hook = renderHook(() => useTestTab(42,null,17,resume,async()=>true,()=>{},false));
    expect(resume).not.toHaveBeenCalled();
    hook.unmount();
  });
  it("keeps the original attempt on save failure", async () => {
    const leave = jasmine.createSpy();
    const close = jasmine.createSpy();
    spyOn(window,"alert");
    spyOn(window,"open").and.returnValue({document:{body:{}},close} as unknown as Window);
    const hook = renderHook(() => useTestTab(42,17,undefined,()=>{},async()=>false,leave,false));
    await act(async () => { await hook.result.current.open(); });
    expect(leave).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(hook.result.current.busy).toBeFalse();
    hook.unmount();
  });
});