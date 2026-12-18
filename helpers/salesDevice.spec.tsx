import { salesDevice, describeDevice } from "./salesDevice";
describe("Sales device labels", () => {
  it("labels a mobile sign-in without the raw user agent or IP", () => {
    const value = salesDevice(new Request("https://example.com", {headers: {
      "user-agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) Chrome/120.0 Mobile Safari/537.36",
      "x-forwarded-for": "192.0.2.1"
    }}), "Sign-in") || "";
    for (const token of ["mobile", "Android", "Chrome", "(Sign-in)"]) expect(value.includes(token)).toBe(true);
    expect(/Mozilla|192\.0\.2\.1/.test(value)).toBe(false);
  });
  it("leaves missing historical information blank", () => {
    expect(describeDevice({clientDeviceType:"unknown",clientDeviceBrand:null,clientDeviceModel:null,clientOs:null,clientBrowser:null,clientAppVersion:null}, "Subscription")).toBe(null);
  });
});