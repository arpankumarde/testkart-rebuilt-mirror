import { createHmac } from "crypto";
import { TEACHAPP_HEADERS, teachAppSigningInput, verifyTeachAppCall } from "./teachAppSignature";

const SECRET = "spec-only-teachapp-secret-of-enough-length";
const ROUTE = "live-courses/purchase";

function storeCall(signature?: string): Request {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const parts = { timestamp, method: "POST", route: ROUTE, store: "5", clientIp: "203.0.113.7", body: "{}" };
  return new Request(`https://testkart.in/_api/${ROUTE}`, {
    method: "POST",
    body: "{}",
    headers: {
      [TEACHAPP_HEADERS.timestamp]: timestamp,
      [TEACHAPP_HEADERS.store]: "5",
      [TEACHAPP_HEADERS.clientIp]: "203.0.113.7",
      [TEACHAPP_HEADERS.signature]: signature ?? createHmac("sha256", SECRET).update(teachAppSigningInput(parts), "utf8").digest("hex"),
    },
  });
}

describe("live classes sold on a TeachApp store", () => {
  let assertSoldOnStore: typeof import("./liveSaleStore").assertSoldOnStore;
  let liveSaleStore: typeof import("./liveSaleStore").liveSaleStore;
  let liveGatewayFor: typeof import("./liveGateway").liveGatewayFor;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    process.env.TEACHAPP_SHARED_SECRET = SECRET;
    ({ assertSoldOnStore, liveSaleStore } = await import("./liveSaleStore"));
    ({ liveGatewayFor } = await import("./liveGateway"));
  });

  it("always pays through PayU", async () => {
    const request = storeCall();
    expect((await verifyTeachAppCall(request))?.storeId).toBe(5);
    expect(await liveGatewayFor(request)).toBe("payu");
  });

  it("takes a call with a wrong signature as Testkart's own", async () => {
    const request = storeCall("0".repeat(64));
    expect(await liveSaleStore(request)).toBeNull();
    expect(await liveGatewayFor(request)).toBe("cashfree");
  });

  it("sells only the store teacher's classes", () => {
    expect(() => assertSoldOnStore({ id: 1, teacherId: 7 }, 8)).toThrowError(/not sold on this website/);
    expect(() => assertSoldOnStore({ id: 1, teacherId: 7 }, 7)).not.toThrow();
    expect(() => assertSoldOnStore(null, 8)).not.toThrow();
  });
});
