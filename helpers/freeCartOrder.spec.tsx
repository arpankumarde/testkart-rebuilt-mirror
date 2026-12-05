import { freeCartOrderResponse } from "./freeCartOrder";
import { handle } from "../endpoints/payment/free-order/return_POST";

const postTo = (url: string) =>
  handle(
    new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "txnid=testkart-abc&udf1=https%3A%2F%2Fexample.com",
    })
  );

describe("freeCartOrderResponse", () => {
  it("says the order is free and done", () => {
    const response = freeCartOrderResponse(42, "testkart-abc");
    expect(response.gateway).toBe("free");
    expect(response.orderId).toBe(42);
    expect(response.amount).toBe("0.00");
  });

  it("never sends an app that does not know free orders to PayU", () => {
    const response = freeCartOrderResponse(42, "testkart-abc");
    for (const url of [response.payuUrl, response.surl, response.furl]) {
      expect(url).toBe("https://testkart.in/_api/payment/free-order/return?orderId=42");
    }
    expect(response.key).toBe("");
    expect(response.hash).toBe("");
  });
});

describe("free-order return page", () => {
  it("sends the app to its payment success link", async () => {
    const response = await postTo(freeCartOrderResponse(42, "testkart-abc").payuUrl);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("testkart://payment/callback?status=success&order_id=42");
  });

  it("ignores posted fields and a bad order id", async () => {
    const response = await postTo("https://testkart.in/_api/payment/free-order/return?orderId=abc");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("testkart://payment/callback?status=success");
  });
});