import React from "react";
import superjson from "superjson";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AIProviderManager } from "../components/AIProviderManager";

type Call = { url: string; body: unknown };

const mount = (claudeConfigured: boolean) => {
  const calls: Call[] = [];
  spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST") calls.push({ url, body: superjson.parse(String(init.body)) });
    const reply = url.endsWith("/test")
      ? { replies: [{ label: "Claude Sonnet 5.6", text: "Ready", ms: 1200 }] }
      : init?.method === "POST"
        ? { message: "Saved" }
        : { aiProvider: "deepseek", deepseekConfigured: true, claudeConfigured };
    return new Response(superjson.stringify(reply), { status: 200 });
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AIProviderManager />
    </QueryClientProvider>
  );
  return calls;
};

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("AIProviderManager", () => {
  afterEach(() => cleanup());

  it("does not let Claude be saved or tested without a key", async () => {
    mount(false);
    fireEvent.click((await screen.findAllByRole("radio"))[1]);
    expect(await screen.findByText(/API key has not been added yet/)).toBeTruthy();
    expect(button("Save changes").disabled).toBeTrue();
    expect(button("Test Claude").disabled).toBeTrue();
  });

  it("tests Claude and saves the switch once the key is there", async () => {
    const calls = mount(true);
    const radios = await screen.findAllByRole("radio");
    expect(button("Save changes").disabled).toBeTrue();
    fireEvent.click(radios[1]);
    fireEvent.click(button("Test Claude"));
    expect(await screen.findByText(/Claude Sonnet 5.6 answered in 1.2s: Ready/)).toBeTruthy();
    fireEvent.click(button("Save changes"));
    await waitFor(() => {
      if (calls.length < 2) throw new Error("not saved yet");
    });
    expect(calls[1].body).toEqual({ aiProvider: "claude" });
  });
});