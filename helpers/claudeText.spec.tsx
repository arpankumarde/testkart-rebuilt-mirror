import { claudeText, ClaudeTextError } from "./claudeText";

const env = process.env as Record<string, string | undefined>;

const reply = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

const ask = (extra: Partial<Parameters<typeof claudeText>[0]> = {}) =>
  claudeText({
    model: "claude-sonnet-5-6",
    messages: [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hello" },
    ],
    ...extra,
  });

const failure = async (body: unknown, status: number) => {
  (globalThis.fetch as unknown as jasmine.Spy).and.resolveTo(reply(body, status));
  try {
    await ask();
  } catch (error) {
    return (error as ClaudeTextError).reason;
  }
  return "no error";
};

describe("claudeText", () => {
  beforeEach(() => {
    env.ANTHROPIC_API_KEY = "test-key";
    spyOn(globalThis, "fetch");
  });

  it("sends the system prompt apart, no sampling settings, and room for thinking", async () => {
    const spy = globalThis.fetch as unknown as jasmine.Spy;
    spy.and.resolveTo(
      reply({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: " Hi " }] })
    );
    expect(await ask({ maxTokens: 300 })).toBe("Hi");
    const [url, init] = spy.calls.mostRecent().args as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key");
    const sent = JSON.parse(init.body as string);
    expect(sent.system).toBe("Be brief.");
    expect(sent.messages).toEqual([{ role: "user", content: "Hello" }]);
    expect(sent.max_tokens).toBe(8300);
    expect(sent.temperature).toBeUndefined();
    expect(sent.output_config).toEqual({ effort: "low" });
  });

  it("asks for JSON and drops a markdown fence", async () => {
    const spy = globalThis.fetch as unknown as jasmine.Spy;
    spy.and.resolveTo(reply({ stop_reason: "end_turn", content: [{ type: "text", text: '```json\n{"a":1}\n```' }] }));
    expect(await ask({ json: true })).toBe('{"a":1}');
    expect(JSON.parse((spy.calls.mostRecent().args[1] as RequestInit).body as string).system).toContain("valid JSON object");
  });

  it("tells the kinds of failure apart", async () => {
    const low = { error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } };
    expect(await failure(low, 400)).toBe("no_balance");
    expect(await failure({ error: { type: "billing_error", message: "x" } }, 402)).toBe("no_balance");
    expect(await failure({ error: { type: "rate_limit_error", details: { error_code: "enforced_spend_limit_reached" } } }, 429)).toBe("no_balance");
    expect(await failure({ error: { type: "authentication_error", message: "x" } }, 401)).toBe("key_rejected");
    expect(await failure({ error: { type: "rate_limit_error", message: "x" } }, 429)).toBe("outage");
    expect(await failure("<html>bad gateway</html>", 502)).toBe("outage");
    expect(await failure({ stop_reason: "refusal", content: [] }, 200)).toBe("refused");
    expect(await failure({ stop_reason: "max_tokens", content: [] }, 200)).toBe("outage");
  });

  it("fails without a key and sends nothing", async () => {
    delete env.ANTHROPIC_API_KEY;
    let reason = "no error";
    try {
      await ask();
    } catch (error) {
      reason = (error as ClaudeTextError).reason;
    }
    expect(reason).toBe("not_configured");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});