import { decodeImageDataUri, describeImageSrcForLog, imageUrlRefusal, safeFetchImage } from "./safeImageFetch";

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const pngBase64 = btoa(String.fromCharCode(...PNG_HEADER));

describe("imageUrlRefusal", () => {
  it("allows https links on our own storage and CDN hosts", () => {
    const refused = [
      "https://cdn.testkart.in/editor-images/a.png",
      "https://cdn.testkart.in:443/uploads/b.jpg?v=2",
      "https://testkart.in/_cdn/static/logo.png",
      "https://www.testkart.in/_cdn/x.png",
      "https://ik.imagekit.io/testkart/folder/c.jpg",
    ].filter((link) => imageUrlRefusal(new URL(link)) !== null);
    expect(refused).toEqual([]);
  });

  it("refuses other hosts, schemes, ports, credentials and internal addresses", () => {
    const allowed = [
      "http://cdn.testkart.in/a.png",
      "https://cdn.testkart.in:8443/a.png",
      "https://user:pass@cdn.testkart.in/a.png",
      "https://cdn.testkart.in.evil.example/a.png",
      "https://evilcdn.testkart.in.example/a.png",
      "https://ik.imagekit.io/someoneelse/a.png",
      "https://ik.imagekit.io/testkart/../someoneelse/a.png",
      "https://ik.imagekit.io/testkart/%2e%2e%2fother/a.png",
      "https://httpbin.org/image/png",
      "https://127.0.0.1/a.png",
      "https://2130706433/a.png",
      "https://127.1/a.png",
      "https://10.255.255.1/a.png",
      "https://169.254.169.254/latest/meta-data/",
      "https://[::1]/a.png",
      "https://[::ffff:169.254.169.254]/a.png",
      "https://8.8.8.8/a.png",
      "https://localhost/a.png",
      "https://elasticsearch/a.png",
      "file:///etc/passwd",
      "gopher://127.0.0.1:6379/_PING",
      "ftp://cdn.testkart.in/a.png",
    ].filter((link) => imageUrlRefusal(new URL(link)) === null);
    expect(allowed).toEqual([]);
  });
});

describe("decodeImageDataUri", () => {
  it("decodes a base64 PNG data URI without fetching", () => {
    const result = decodeImageDataUri(`data:image/png;base64,${pngBase64}`);
    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.contentType).toBe("image/png");
      expect(Array.from(result.bytes)).toEqual(PNG_HEADER);
    }
  });

  it("refuses non-images, non-base64, oversize and types pdfmake cannot embed", () => {
    const webp = btoa(String.fromCharCode(...[0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]));
    const results = [
      decodeImageDataUri(`data:text/html;base64,${btoa("<script>")}`),
      decodeImageDataUri("data:image/svg+xml,<svg></svg>"),
      decodeImageDataUri(`data:image/webp;base64,${webp}`),
      decodeImageDataUri(`data:image/png;base64,${btoa("not a png at all")}`),
      decodeImageDataUri(`data:image/png;base64,${pngBase64}`, 4),
      decodeImageDataUri("data:image/png;base64,***"),
    ].map((result) => result.ok);
    expect(results).toEqual([false, false, false, false, false, false]);
  });
});

describe("describeImageSrcForLog", () => {
  it("keeps only scheme and host, never paths or tokens", () => {
    expect(describeImageSrcForLog("https://cdn.testkart.in/a.png?token=secret")).toBe("https://cdn.testkart.in");
    expect(describeImageSrcForLog(`data:image/png;base64,${pngBase64}`)).toBe("data URI");
    expect(describeImageSrcForLog("not a url")).toBe("unparseable link");
  });
});

describe("safeFetchImage", () => {
  it("never calls fetch for refused links", async () => {
    const fetchSpy = spyOn(globalThis, "fetch").and.rejectWith(new Error("fetch must not be called"));
    const results = await Promise.all(
      [
        "http://169.254.169.254/latest/meta-data/",
        "https://127.0.0.1:3333/_api/meta",
        "http://postman-echo.com/redirect-to?url=http%3A%2F%2F169.254.169.254%2F",
        "https://httpbin.org/image/png",
        "file:///etc/passwd",
        "/relative/a.png",
      ].map((src) => safeFetchImage(src))
    );
    expect(results.every((result) => !result.ok)).toBeTrue();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("decodes data URIs without calling fetch", async () => {
    const fetchSpy = spyOn(globalThis, "fetch").and.rejectWith(new Error("fetch must not be called"));
    const result = await safeFetchImage(`data:image/png;base64,${pngBase64}`);
    expect(result.ok).toBeTrue();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
