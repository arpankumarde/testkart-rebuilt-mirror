import { sendAdminLoginAlert, sendAdminPasswordChangedAlert } from "./adminLoginAlert";
import { renderAdminSecurityEmail } from "./adminSecurityEmail";

const admin = { id: 1, email: "admin@example.test", fullName: "Test Admin" };
const chromeUa =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

type Sent = { from: string; to: unknown; reply_to: unknown; subject: string; html: string; text: string };

async function run(
  headers: Record<string, string>,
  countryReply: (url: string) => Response,
  send: typeof sendAdminLoginAlert = sendAdminLoginAlert
) {
  const lookups: string[] = [];
  let sent: Sent | null = null;
  process.env.RESEND_API_KEY = "re_test";
  const spy = jasmine.isSpy(globalThis.fetch)
    ? (globalThis.fetch as unknown as jasmine.Spy)
    : spyOn(globalThis, "fetch");
  spy.and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("api.country.is")) {
      lookups.push(url);
      return countryReply(url);
    }
    if (url.includes("api.resend.com")) {
      sent = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: "email_1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  await send(
    admin,
    new Request("https://example.test/_api/admin/login", { headers: { "user-agent": chromeUa, ...headers } }),
    new Date("2026-12-19T10:00:00Z")
  );
  return { sent: sent as Sent | null, lookups };
}

describe("sendAdminLoginAlert", () => {
  it("looks the IP up and mails the admin from the security address", async () => {
    const { sent, lookups } = await run({ "x-floot-client-ip": "49.36.10.20" }, () =>
      Response.json({ ip: "49.36.10.20", country: "IN" })
    );
    expect(lookups).toEqual(["https://api.country.is/49.36.10.20"]);
    expect(sent).not.toBeNull();
    expect(sent!.from).toBe("Testkart Security <security@mail.testkart.in>");
    expect(sent!.reply_to).toBe("arpan+security@testkart.in");
    expect(sent!.to).toBe("admin@example.test");
    expect(sent!.subject).toBe("New admin sign-in from India");
    expect(sent!.html).toContain("49.36.10.20");
    expect(sent!.html).toContain("India");
    expect(sent!.text).toContain("Chrome on Windows");
  });

  it("trusts CF-IPCountry only behind Cloudflare", async () => {
    const behind = await run(
      { "x-floot-client-ip": "172.70.1.2", "cf-connecting-ip": "81.2.69.160", "cf-ipcountry": "GB" },
      () => Response.json({ country: "US" })
    );
    expect(behind.lookups).toEqual([]);
    expect(behind.sent!.subject).toBe("New admin sign-in from United Kingdom");
    expect(behind.sent!.html).toContain("81.2.69.160");

    const forged = await run({ "x-floot-client-ip": "49.36.10.20", "cf-ipcountry": "GB" }, () =>
      Response.json({ country: "IN" })
    );
    expect(forged.sent!.subject).toBe("New admin sign-in from India");
  });

  it("still sends when the lookup fails", async () => {
    const { sent } = await run({ "x-floot-client-ip": "49.36.10.20" }, () => new Response("down", { status: 503 }));
    expect(sent!.subject).toBe("New admin sign-in from Unknown");
  });
});

describe("sendAdminPasswordChangedAlert", () => {
  it("mails the admin from the security address with the reply address", async () => {
    const { sent } = await run(
      { "x-floot-client-ip": "49.36.10.20" },
      () => Response.json({ country: "IN" }),
      sendAdminPasswordChangedAlert
    );
    expect(sent!.from).toBe("Testkart Security <security@mail.testkart.in>");
    expect(sent!.reply_to).toBe("arpan+security@testkart.in");
    expect(sent!.to).toBe("admin@example.test");
    expect(sent!.subject).toBe("Your Testkart admin password was changed");
    expect(sent!.html).toContain("49.36.10.20");
    expect(sent!.html).toContain("https://cdn.testkart.in/brand/logo-light.png");
    expect(sent!.html).toContain("https://cdn.testkart.in/brand/logo-dark.png");
    expect(sent!.html + sent!.text).not.toContain("arpan+security");
    expect(sent!.text).toContain("signed out everywhere");
  });

  it("says only other devices were signed out when changed from the profile", async () => {
    const { sent } = await run(
      { "x-floot-client-ip": "49.36.10.20" },
      () => Response.json({ country: "IN" }),
      (who, request, at) => sendAdminPasswordChangedAlert(who, request, at, "profile")
    );
    expect(sent!.text).toContain("Your other devices have been signed out");
    expect(sent!.text).not.toContain("signed out everywhere");
  });
});

describe("renderAdminSecurityEmail", () => {
  it("escapes the name and keeps the reset link whole", () => {
    const url = "https://testkart.in/admin/reset-password#token=abc-_123";
    const { html, text } = renderAdminSecurityEmail({
      subject: "Reset",
      preheader: "Once",
      heading: "Reset",
      name: "<b>A</b>",
      paragraphs: ["Hello"],
      cta: { label: "Set a new password", url },
      warning: "Do not use the link.",
    });
    expect(html).toContain(`href="${url}"`);
    expect(html).not.toContain("<b>A</b>");
    expect(text).toContain(url);
  });
});
