import React from "react";
import { render, fireEvent, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminSearchInsights from "../pages/admin.search-insights";
import { searchReportPreset, searchReportRangeDays, shiftCalendarDate } from "./searchReportDateRange";

describe("Search Insights date filter interface", () => {
  it("loads today, changes to yesterday and applies a custom date range", async () => {
    const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
    const fetchSpy = spyOn(globalThis, "fetch").and.callFake(async (input) => {
      const url = new URL(String(input), "https://testkart.in");
      const startDate = url.searchParams.get("startDate")!;
      const endDate = url.searchParams.get("endDate")!;
      return new Response(JSON.stringify({
        startDate,endDate,days:searchReportRangeDays({startDate,endDate}),total:3,queryTotal:3,groupedTotal:0,hidden:0,
        firstDay:startDate,firstQueryDay:startDate,daily:[{date:startDate,count:3}],queries:[{query:"neet mock test",count:3}],topics:[],
      }));
    });
    const calledWithRange = (range: {startDate:string;endDate:string}) => fetchSpy.calls.allArgs().some(([url]) =>
      String(url).includes("startDate="+range.startDate+"&endDate="+range.endDate));
    try {
      render(<QueryClientProvider client={client}><AdminSearchInsights/></QueryClientProvider>);
      await screen.findByText("neet mock test");
      expect(calledWithRange(searchReportPreset("today"))).toBeTrue();
      fireEvent.click(screen.getByRole("button",{name:"Yesterday"}));
      await waitFor(() => expect(calledWithRange(searchReportPreset("yesterday"))).toBeTrue());
      fireEvent.click(screen.getByRole("button",{name:"Custom"}));
      const today = searchReportPreset("today").endDate;
      const range = {startDate:shiftCalendarDate(today,-5),endDate:shiftCalendarDate(today,-3)};
      fireEvent.change(screen.getByLabelText("Start date"),{target:{value:range.startDate}});
      fireEvent.change(screen.getByLabelText("End date"),{target:{value:range.endDate}});
      expect(calledWithRange(range)).toBeFalse();
      fireEvent.click(screen.getByRole("button",{name:"Apply"}));
      await waitFor(() => expect(calledWithRange(range)).toBeTrue());
      await screen.findByText("neet mock test");
      expect(screen.getByRole("heading",{name:"Daily searches"})).toBeTruthy();
    } finally { cleanup(); client.clear(); }
  });
});