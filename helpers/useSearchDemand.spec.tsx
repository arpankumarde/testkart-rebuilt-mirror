import { act, renderHook } from "@testing-library/react";
import { recordPublicSearch, useSettledSearchDemand } from "./useSearchDemand";

describe("public search demand collection", () => {
  it("batches the first form submission promptly and records settled catalogue searches once", () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date("2026-12-24T10:00:00Z"));
    try {
      const fetchSpy = spyOn(globalThis, "fetch").and.resolveTo({ok:false} as Response);
      recordPublicSearch("neet mock test");
      jasmine.clock().tick(699);
      expect(fetchSpy).not.toHaveBeenCalled();
      jasmine.clock().tick(1);
      expect(fetchSpy.calls.count()).toBe(1);
      const first = JSON.parse(String(fetchSpy.calls.mostRecent().args[1]?.body));
      expect(first.entries).toEqual([{query:"neet mock test",count:1}]);
      const {result, unmount} = renderHook(() => useSettledSearchDemand("Courses"));
      act(() => result.current.change("n"));
      jasmine.clock().tick(300);
      act(() => result.current.change("neet"));
      jasmine.clock().tick(1599);
      expect(fetchSpy.calls.count()).toBe(1);
      jasmine.clock().tick(1);
      act(() => result.current.commit("neet")); // Explicit submission after settling must not double-count.
      jasmine.clock().tick(15_000);
      expect(fetchSpy.calls.count()).toBe(2);
      const second = JSON.parse(String(fetchSpy.calls.mostRecent().args[1]?.body));
      expect(second.entries).toEqual([{query:"neet",count:1}]);
      act(() => result.current.commit("neet mock test 2027"));
      act(() => result.current.commit("neet mock test 2026"));
      act(() => result.current.commit("neet mock test 2026"));
      act(() => result.current.commit("private name biology"));
      jasmine.clock().tick(15_000);
      expect(fetchSpy.calls.count()).toBe(3);
      const third = JSON.parse(String(fetchSpy.calls.mostRecent().args[1]?.body));
      expect(third.entries).toEqual([{query:"neet mock test 2027",count:1},{query:"neet mock test 2026",count:1},{topic:{exam:"",subject:"Biology",resource:"Courses"},count:1}]);
      unmount();
    } finally {
      jasmine.clock().uninstall();
    }
  });
});