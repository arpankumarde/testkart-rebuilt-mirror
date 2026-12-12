import "./loadEnv.js";
import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { serve } from '@hono/node-server';

const app = new Hono();

// Endpoint middleware (endpointMiddleware.tsx, endpointMiddlewareRuntime.tsx).
function __floot_middlewareModule(file) {
  switch (file) {
    case "endpoints/_middleware.js": return import("./endpoints/_middleware.js");
    default: return null;
  }
}
function __floot_middlewareExcepts(list, info) {
  if (!Array.isArray(list)) return false;
  const name = info.route + "_" + info.method;
  for (const entry of list) {
    if (typeof entry !== "string") continue;
    if (entry === info.route || entry === name) return true;
    if (entry.endsWith("/*") && info.route.startsWith(entry.slice(0, -1))) return true;
  }
  return false;
}
function __floot_isResponse(value) {
  return value instanceof Response || (!!value && !!value.constructor && value.constructor.name === "Response");
}
function __floot_isRequest(value) {
  return value instanceof Request || (!!value && !!value.constructor && value.constructor.name === "Request");
}
// A Request returned by before() replaces the request for everything below:
// its HEADERS are taken. The method, the URL and the body stay the original's
// (middleware never had the body), so a level can add, change or drop a
// header and nothing else.
function __floot_requestWithHeaders(request, headers) {
  const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body !== null;
  return new Request(request.url, {
    method: request.method,
    headers: new Headers(headers),
    body: hasBody ? request.body : undefined,
    signal: request.signal,
    redirect: request.redirect,
    ...(hasBody ? { duplex: "half" } : {}),
  });
}
const __FLOOT_BODY_READERS = ["arrayBuffer", "blob", "bytes", "formData", "json", "text"];
// What before() and after() receive: the method, URL and headers. The body
// stays with the endpoint (it can be read once), so reading it here throws
// with the reason instead of failing later inside the endpoint.
function __floot_withoutBody(request, file) {
  const copy = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    signal: request.signal,
  });
  const refuse = () => {
    throw new Error(file + ": the request body is not available in middleware. Read it in the endpoint.");
  };
  for (const name of __FLOOT_BODY_READERS) {
    Object.defineProperty(copy, name, { value: refuse });
  }
  Object.defineProperty(copy, "body", { get: refuse });
  return copy;
}
async function __floot_withMiddleware(chain, info, original, handle) {
  const passed = [];
  let request = original;
  let context = {};
  let response;
  let failed = false;
  let failure;
  try {
    for (const file of chain) {
      const loading = __floot_middlewareModule(file);
      if (!loading) throw new Error("Endpoint middleware " + file + " is missing from this build.");
      const mod = await loading;
      if (__floot_middlewareExcepts(mod.except, info)) continue;
      if (typeof mod.before === "function") {
        const out = await mod.before(__floot_withoutBody(request, file), context, info);
        if (__floot_isResponse(out)) {
          response = out;
          console.info("[middleware] " + file + " answered " + out.status + " for " + info.method + " " + info.route + "; the endpoint did not run");
          break;
        }
        if (__floot_isRequest(out)) request = __floot_requestWithHeaders(request, out.headers);
        else if (out && typeof out === "object") context = Object.assign({}, context, out);
      }
      passed.push({ file, mod });
    }
    if (response === undefined) response = await handle(request, context);
  } catch (e) {
    failed = true;
    failure = e;
  }
  const afters = passed.filter(({ mod }) => typeof mod.after === "function");
  if (failed) {
    for (let i = afters.length - 1; i >= 0; i--) {
      try {
        await afters[i].mod.after(
          __floot_withoutBody(request, afters[i].file),
          new Response("Internal Server Error", { status: 500 }),
          Object.assign({}, info, { error: failure }),
        );
      } catch (e) {
        console.error("[middleware] " + afters[i].file + " after() threw while reporting an error", e);
      }
    }
    throw failure;
  }
  // Not a Response: the route answers "Invalid response format" as it always has.
  if (afters.length === 0 || !__floot_isResponse(response)) return response;
  let current = response;
  try {
    // A copy whose headers can be set (a fetch() or redirect() response's cannot).
    current = new Response(response.body, response);
  } catch {
    current = response;
  }
  for (let i = afters.length - 1; i >= 0; i--) {
    const out = await afters[i].mod.after(__floot_withoutBody(request, afters[i].file), current, info);
    if (__floot_isResponse(out)) current = out;
  }
  return current;
}

app.get('_api/meta',async c => {
  try {
    const { handle } = await import("./endpoints/meta_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"meta","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/blog/list',async c => {
  try {
    const { handle } = await import("./endpoints/blog/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/blog/post',async c => {
  try {
    const { handle } = await import("./endpoints/blog/post_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/post","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/cart/add',async c => {
  try {
    const { handle } = await import("./endpoints/cart/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"cart/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mcp/admin',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/news/list',async c => {
  try {
    const { handle } = await import("./endpoints/news/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"news/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/shop/list',async c => {
  try {
    const { handle } = await import("./endpoints/shop/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/cart/items',async c => {
  try {
    const { handle } = await import("./endpoints/cart/items_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"cart/items","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/list',async c => {
  try {
    const { handle } = await import("./endpoints/exams/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/admin',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/stats',async c => {
  try {
    const { handle } = await import("./endpoints/admin/stats_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/stats","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/blog/react',async c => {
  try {
    const { handle } = await import("./endpoints/blog/react_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/react","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/ifsc-lookup',async c => {
  try {
    const { handle } = await import("./endpoints/ifsc-lookup_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"ifsc-lookup","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mcp/teacher',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/orders/list',async c => {
  try {
    const { handle } = await import("./endpoints/orders/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"orders/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/reader/info',async c => {
  try {
    const { handle } = await import("./endpoints/reader/info_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"reader/info","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/reader/page',async c => {
  try {
    const { handle } = await import("./endpoints/reader/page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"reader/page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/static-page',async c => {
  try {
    const { handle } = await import("./endpoints/static-page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"static-page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/login',async c => {
  try {
    const { handle } = await import("./endpoints/admin/login_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/login","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/orders',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/logout',async c => {
  try {
    const { handle } = await import("./endpoints/auth/logout_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/logout","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/auth/session',async c => {
  try {
    const { handle } = await import("./endpoints/auth/session_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/session","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/bundles/list',async c => {
  try {
    const { handle } = await import("./endpoints/bundles/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"bundles/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/careers/list',async c => {
  try {
    const { handle } = await import("./endpoints/careers/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"careers/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/cart/remove',async c => {
  try {
    const { handle } = await import("./endpoints/cart/remove_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"cart/remove","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/teacher',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/news/details',async c => {
  try {
    const { handle } = await import("./endpoints/news/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"news/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/reviews/list',async c => {
  try {
    const { handle } = await import("./endpoints/reviews/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"reviews/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/shop/details',async c => {
  try {
    const { handle } = await import("./endpoints/shop/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/shop/related',async c => {
  try {
    const { handle } = await import("./endpoints/shop/related_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/related","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/logout',async c => {
  try {
    const { handle } = await import("./endpoints/admin/logout_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/logout","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/session',async c => {
  try {
    const { handle } = await import("./endpoints/admin/session_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/session","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/homepage/data',async c => {
  try {
    const { handle } = await import("./endpoints/homepage/data_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"homepage/data","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-media',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-media_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-media","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/tests/details',async c => {
  try {
    const { handle } = await import("./endpoints/tests/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tests/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/upload-limits',async c => {
  try {
    const { handle } = await import("./endpoints/upload-limits_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload-limits","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/r2-list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/r2-list_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/r2-list","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/send_otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/send_otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/send_otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/blog/reactions',async c => {
  try {
    const { handle } = await import("./endpoints/blog/reactions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/reactions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/careers/apply',async c => {
  try {
    const { handle } = await import("./endpoints/careers/apply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"careers/apply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/orders/details',async c => {
  try {
    const { handle } = await import("./endpoints/orders/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"orders/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/delete',async c => {
  try {
    const { handle } = await import("./endpoints/upload/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/inquiries',async c => {
  try {
    const { handle } = await import("./endpoints/admin/inquiries_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/inquiries","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/news/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/news/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/news/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/api-token',async c => {
  try {
    const { handle } = await import("./endpoints/auth/api-token_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/api-token","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/blog/categories',async c => {
  try {
    const { handle } = await import("./endpoints/blog/categories_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/categories","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/bundles/details',async c => {
  try {
    const { handle } = await import("./endpoints/bundles/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"bundles/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/careers/details',async c => {
  try {
    const { handle } = await import("./endpoints/careers/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"careers/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/contact/submit',async c => {
  try {
    const { handle } = await import("./endpoints/contact/submit_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"contact/submit","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/courses/details',async c => {
  try {
    const { handle } = await import("./endpoints/courses/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"courses/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/courses/related',async c => {
  try {
    const { handle } = await import("./endpoints/courses/related_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"courses/related","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/files/pdf-proxy',async c => {
  try {
    const { handle } = await import("./endpoints/files/pdf-proxy_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"files/pdf-proxy","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/homepage/search',async c => {
  try {
    const { handle } = await import("./endpoints/homepage/search_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"homepage/search","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/reviews/submit',async c => {
  try {
    const { handle } = await import("./endpoints/reviews/submit_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"reviews/submit","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/team/me',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/me_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/me","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/presign',async c => {
  try {
    const { handle } = await import("./endpoints/upload/presign_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/presign","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exams/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/sales/team',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/team_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/team","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/analytics/track',async c => {
  try {
    const { handle } = await import("./endpoints/analytics/track_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"analytics/track","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/verify_otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/verify_otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/verify_otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-content/get',async c => {
  try {
    const { handle } = await import("./endpoints/exam-content/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-content/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/exam-focus/save',async c => {
  try {
    const { handle } = await import("./endpoints/exam-focus/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-focus/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/admin/token',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin/token_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin/token","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/oauth/token',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/oauth/token_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/oauth/token","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/inquiry',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/inquiry_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/inquiry","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/sessions',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/sessions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/sessions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teachers/avatars',async c => {
  try {
    const { handle } = await import("./endpoints/teachers/avatars_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teachers/avatars","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teachers/profile',async c => {
  try {
    const { handle } = await import("./endpoints/teachers/profile_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teachers/profile","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/tests/by-subject',async c => {
  try {
    const { handle } = await import("./endpoints/tests/by-subject_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tests/by-subject","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/admins/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/scripts/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/scripts/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/scripts/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/bundles/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/bundles/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"bundles/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/courses/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/courses/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"courses/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/shop/enroll-free',async c => {
  try {
    const { handle } = await import("./endpoints/shop/enroll-free_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/enroll-free","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/shop/preview-page',async c => {
  try {
    const { handle } = await import("./endpoints/shop/preview-page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/preview-page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/team/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/tests/leaderboard',async c => {
  try {
    const { handle } = await import("./endpoints/tests/leaderboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tests/leaderboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/bundles/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/bundles/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/bundles/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/careers/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/impersonate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/impersonate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/impersonate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/news/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/news/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/news/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/news/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/news/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/news/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/blog/comments/list',async c => {
  try {
    const { handle } = await import("./endpoints/blog/comments/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/comments/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/certificate/public',async c => {
  try {
    const { handle } = await import("./endpoints/certificate/public_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"certificate/public","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/email/unsubscribe',async c => {
  try {
    const { handle } = await import("./endpoints/email/unsubscribe_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"email/unsubscribe","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/custom-names',async c => {
  try {
    const { handle } = await import("./endpoints/exams/custom-names_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/custom-names","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-tests/details',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/live-tests/enroll',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/enroll_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/enroll","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/teacher/token',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher/token_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher/token","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/promo-codes/public',async c => {
  try {
    const { handle } = await import("./endpoints/promo-codes/public_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"promo-codes/public","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/shop/files',async c => {
  try {
    const { handle } = await import("./endpoints/student/shop/files_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/shop/files","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/exams/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/exams/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/exams/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/trash/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/trash/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/trash/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/test-items/details',async c => {
  try {
    const { handle } = await import("./endpoints/test-items/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"test-items/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/tests/enroll-free',async c => {
  try {
    const { handle } = await import("./endpoints/tests/enroll-free_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tests/enroll-free","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-usage/logs',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-usage/logs_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-usage/logs","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/earnings/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/earnings/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/earnings/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exams/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exams/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exams/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/products/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/products/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/products/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/students/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/students/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/students/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/teachers/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/auth/oauth_callback',async c => {
  try {
    const { handle } = await import("./endpoints/auth/oauth_callback_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/oauth_callback","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mcp/admin/authorize',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin/authorize_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin/authorize","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/admin/register',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin/register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin/register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mcp/oauth/authorize',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/oauth/authorize_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/oauth/authorize","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/oauth/register',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/oauth/register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/oauth/register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/ai/rewrite',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai/rewrite_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai/rewrite","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/assets/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/assets/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/assets/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/team/leave',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/leave_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/leave","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/admins/options',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/options_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/options","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-connections',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-connections_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-connections","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/blog/posts/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/posts/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/posts/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/orders/invoice',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/invoice_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/invoice","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/refund',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/refund_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/refund","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/sales/contacts',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/contacts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/contacts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/auth/oauth_authorize',async c => {
  try {
    const { handle } = await import("./endpoints/auth/oauth_authorize_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/oauth_authorize","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/send-email-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/send-email-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/send-email-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/courses/enroll-free',async c => {
  try {
    const { handle } = await import("./endpoints/courses/enroll-free_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"courses/enroll-free","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/demo-request/submit',async c => {
  try {
    const { handle } = await import("./endpoints/demo-request/submit_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"demo-request/submit","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-products/counts',async c => {
  try {
    const { handle } = await import("./endpoints/exam-products/counts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-products/counts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/live-tests/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/admin/authorize',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/admin/authorize_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/admin/authorize","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/bank-details',async c => {
  try {
    const { handle } = await import("./endpoints/student/bank-details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/bank-details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/bank-details',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bank-details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bank-details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/bundles/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/team/invite',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/invite_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/invite","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/team/remove',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/remove_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/remove","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/blog/posts/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/posts/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/posts/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/careers/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/careers/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/careers/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/finance/summary',async c => {
  try {
    const { handle } = await import("./endpoints/admin/finance/summary_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/finance/summary","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/profile/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/profile/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/profile/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/scripts/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/scripts/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/scripts/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/support/threads',async c => {
  try {
    const { handle } = await import("./endpoints/admin/support/threads_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/support/threads","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/well-known/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/well-known/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/well-known/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/blog/comments/create',async c => {
  try {
    const { handle } = await import("./endpoints/blog/comments/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"blog/comments/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mcp/teacher/authorize',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher/authorize_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher/authorize","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/teacher/register',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher/register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher/register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/payment/payu/redirect',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/redirect_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/redirect","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/promo-codes/validate',async c => {
  try {
    const { handle } = await import("./endpoints/promo-codes/validate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"promo-codes/validate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/earnings/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/earnings/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/earnings/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/products/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/students/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/students/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/students/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/team/respond',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/team/respond_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/team/respond","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/trash/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/trash/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/trash/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/account/close-request',async c => {
  try {
    const { handle } = await import("./endpoints/account/close-request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/close-request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-usage/summary',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-usage/summary_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-usage/summary","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/dashboard/trends',async c => {
  try {
    const { handle } = await import("./endpoints/admin/dashboard/trends_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/dashboard/trends","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/withdrawals/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/withdrawals/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/withdrawals/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/verify-email-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/verify-email-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/verify-email-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/careers/upload-resume',async c => {
  try {
    const { handle } = await import("./endpoints/careers/upload-resume_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"careers/upload-resume","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-tests/leaderboard',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/leaderboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/leaderboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mcp/teacher/authorize',async c => {
  try {
    const { handle } = await import("./endpoints/mcp/teacher/authorize_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mcp/teacher/authorize","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/callback',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/callback_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/callback","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/initiate',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/initiate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/initiate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/redirect',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/redirect_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/redirect","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/course/lessons',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/lessons_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/lessons","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/enrolled-tests',async c => {
  try {
    const { handle } = await import("./endpoints/student/enrolled-tests_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/enrolled-tests","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/orders/invoice',async c => {
  try {
    const { handle } = await import("./endpoints/student/orders/invoice_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/orders/invoice","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/shop/download',async c => {
  try {
    const { handle } = await import("./endpoints/student/shop/download_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/shop/download","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/shop/purchases',async c => {
  try {
    const { handle } = await import("./endpoints/student/shop/purchases_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/shop/purchases","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/wallet/balance',async c => {
  try {
    const { handle } = await import("./endpoints/student/wallet/balance_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/wallet/balance","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/ai-connections',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai-connections_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai-connections","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/assets/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/assets/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/assets/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/assets/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/assets/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/assets/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/assets/rename',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/assets/rename_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/assets/rename","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/bulk',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/bulk_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/bulk","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/questions/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/reviews/latest',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/reviews/latest_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/reviews/latest","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/trash/restore',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/trash/restore_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/trash/restore","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/account/billing-details',async c => {
  try {
    const { handle } = await import("./endpoints/account/billing-details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/billing-details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-questions/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/bank-details/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/bank-details/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/bank-details/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content/dashboard',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content/dashboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content/dashboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-content/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/reconcile',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/reconcile_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/reconcile","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/static-pages/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/static-pages/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/static-pages/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/tests/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/tests/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/tests/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/establish_session',async c => {
  try {
    const { handle } = await import("./endpoints/auth/establish_session_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/establish_session","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/course/progress',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/progress_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/progress","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/profile/update',async c => {
  try {
    const { handle } = await import("./endpoints/student/profile/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/profile/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/withdrawal/list',async c => {
  try {
    const { handle } = await import("./endpoints/student/withdrawal/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/withdrawal/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/sales',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/sales_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/sales","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/bundles/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/bundles/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/bundles/details',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/bundles/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/courses/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/courses/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/courses/details',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/courses/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/dashboard/stats',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/dashboard/stats_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/dashboard/stats","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-tests/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/profile/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/profile/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/profile/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/support/threads',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/support/threads_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/support/threads","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/test-items/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/withdrawal/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/withdrawal/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/withdrawal/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/multipart/parts',async c => {
  try {
    const { handle } = await import("./endpoints/upload/multipart/parts_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/multipart/parts","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/account/billing-details',async c => {
  try {
    const { handle } = await import("./endpoints/account/billing-details_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/billing-details","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-questions/stats',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/stats_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/stats","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/blog/comments/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/comments/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/comments/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/blog/posts/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/posts/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/posts/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/blog/posts/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/posts/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/posts/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/dashboard/overview',async c => {
  try {
    const { handle } = await import("./endpoints/admin/dashboard/overview_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/dashboard/overview","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-subjects/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-subjects/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-subjects/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exams/bulk-update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/bulk-update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/bulk-update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/stopImpersonating',async c => {
  try {
    const { handle } = await import("./endpoints/admin/stopImpersonating_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/stopImpersonating","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/well-known/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/well-known/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/well-known/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/popular-with-tests',async c => {
  try {
    const { handle } = await import("./endpoints/exams/popular-with-tests_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/popular-with-tests","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/bundles/enrolled',async c => {
  try {
    const { handle } = await import("./endpoints/student/bundles/enrolled_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/bundles/enrolled","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/enrolled-courses',async c => {
  try {
    const { handle } = await import("./endpoints/student/enrolled-courses_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/enrolled-courses","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/wallet/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/student/wallet/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/wallet/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/ai/generate-all',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai/generate-all_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai/generate-all","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/bundles/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/courses/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/earnings/balance',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/earnings/balance_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/earnings/balance","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/note',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/note_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/note","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/products/details',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/promo-codes/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/promo-codes/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/promo-codes/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/update-role',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/update-role_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/update-role","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/ai-usage/by-teacher',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-usage/by-teacher_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-usage/by-teacher","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/blog/product-search',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/product-search_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/product-search","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/bundles/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/bundles/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/bundles/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/catalogue/dashboard',async c => {
  try {
    const { handle } = await import("./endpoints/admin/catalogue/dashboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/catalogue/dashboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/courses/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/courses/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/courses/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-dashboard/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-dashboard/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-dashboard/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/invoice-zip',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/invoice-zip_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/invoice-zip","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/mark-failed',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/mark-failed_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/mark-failed","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/login_with_password',async c => {
  try {
    const { handle } = await import("./endpoints/auth/login_with_password_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/login_with_password","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/bank-details/add',async c => {
  try {
    const { handle } = await import("./endpoints/student/bank-details/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/bank-details/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/certificates/list',async c => {
  try {
    const { handle } = await import("./endpoints/student/certificates/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/certificates/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/ai/generate-list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai/generate-list_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai/generate-list","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/academy',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/academy_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/academy","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/reviews',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/reviews_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/reviews","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/summary',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/summary_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/summary","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/bank-details/add',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bank-details/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bank-details/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-test/details',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-test/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-test/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-questions/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-questions/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/bank-details/verify',async c => {
  try {
    const { handle } = await import("./endpoints/admin/bank-details/verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/bank-details/verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/blog/categories/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/categories/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/categories/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/careers/applications',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/applications_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/applications","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reviews/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/email-templates/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/email-templates/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/email-templates/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-categories/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-categories/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-categories/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/products/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/products/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/products/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/sales/contacts/sync',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/contacts/sync_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/contacts/sync","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/settings/ai-provider',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/ai-provider_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/ai-provider","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/static-pages/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/static-pages/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/static-pages/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/teachers/toggle-drm',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/toggle-drm_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/toggle-drm","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/withdrawals/process',async c => {
  try {
    const { handle } = await import("./endpoints/admin/withdrawals/process_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/withdrawals/process","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/email-login/send-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/email-login/send-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/email-login/send-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/payments',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/payments_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/payments","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/products',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/products_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/products","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/analytics/students',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/analytics/students_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/analytics/students","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/courses/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/courses/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/courses/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/dashboard/overview',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/dashboard/overview_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/dashboard/overview","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-test/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-test/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-test/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/course',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/course_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/course","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/question-bank/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/plans',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/plans_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/plans","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-items/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-items/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-items/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/multipart/complete',async c => {
  try {
    const { handle } = await import("./endpoints/upload/multipart/complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/multipart/complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/multipart/initiate',async c => {
  try {
    const { handle } = await import("./endpoints/upload/multipart/initiate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/multipart/initiate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-edit/session',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-edit/session_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-edit/session","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/deleted-accounts/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/deleted-accounts/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/deleted-accounts/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/publish',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-subjects/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-subjects/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-subjects/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-subjects/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-subjects/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-subjects/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-subjects/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-subjects/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-subjects/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/reconcile-all',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/reconcile-all_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/reconcile-all","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/resend-emails',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/resend-emails_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/resend-emails","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/sales/contacts/detail',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/contacts/detail_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/contacts/detail","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/settings/ai-provider',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/ai-provider_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/ai-provider","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/settings/subscription',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/subscription_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/subscription","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscriptions/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/support/thread/reply',async c => {
  try {
    const { handle } = await import("./endpoints/admin/support/thread/reply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/support/thread/reply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/upload-limits/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/upload-limits/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/upload-limits/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/user/toggle-verified',async c => {
  try {
    const { handle } = await import("./endpoints/admin/user/toggle-verified_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/user/toggle-verified","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/email-signup/send-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/email-signup/send-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/email-signup/send-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/mobile-login/send-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/mobile-login/send-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/mobile-login/send-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-tests/check-enrollment',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/check-enrollment_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/check-enrollment","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/enrolled-live-tests',async c => {
  try {
    const { handle } = await import("./endpoints/student/enrolled-live-tests_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/enrolled-live-tests","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/test-item/questions',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/questions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/questions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/wallet/transactions',async c => {
  try {
    const { handle } = await import("./endpoints/student/wallet/transactions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/wallet/transactions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/withdrawal/request',async c => {
  try {
    const { handle } = await import("./endpoints/student/withdrawal/request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/withdrawal/request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/certificates/issued',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/certificates/issued_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/certificates/issued","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/attempt',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/attempt_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/attempt","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/student',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/student_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/student","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/promo-codes/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/promo-codes/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/promo-codes/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/promo-codes/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/promo-codes/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/promo-codes/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/promo-codes/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/promo-codes/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/promo-codes/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-items/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/withdrawal/request',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/withdrawal/request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/withdrawal/request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/bank-details/pan-image',async c => {
  try {
    const { handle } = await import("./endpoints/admin/bank-details/pan-image_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/bank-details/pan-image","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/custom-exam-names/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/generate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/generate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/generate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-tests/deactivate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-tests/deactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-tests/deactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/sales/contacts/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/contacts/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/contacts/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/settings/subscription',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/subscription_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/subscription","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/support/thread/status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/support/thread/status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/support/thread/status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/email-login/verify-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/email-login/verify-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/email-login/verify-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/mobile-signup/send-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/mobile-signup/send-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/mobile-signup/send-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/certificate/public-download',async c => {
  try {
    const { handle } = await import("./endpoints/certificate/public-download_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"certificate/public-download","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/payment/payu/bundle-redirect',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/bundle-redirect_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/bundle-redirect","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/verify-pending',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/verify-pending_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/verify-pending","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-tests/analytics',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/analytics_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/analytics","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/onboarding/complete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/onboarding/complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/onboarding/complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/students',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/students_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/students","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/accept-ai',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/accept-ai_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/accept-ai","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/questions/by-subject',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/by-subject_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/by-subject","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/relationship-manager',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/relationship-manager_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/relationship-manager","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/sponsor-student/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/sponsor-student/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/sponsor-student/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subscription/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/history',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/history_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/history","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/blog/categories/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/categories/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/categories/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/blog/categories/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/categories/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/categories/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/blog/comments/moderate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/blog/comments/moderate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/blog/comments/moderate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-preview/details',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-preview/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-preview/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-preview/status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-preview/status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-preview/status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reviews/review',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/review_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/review","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/email-templates/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/email-templates/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/email-templates/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-categories/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-categories/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-categories/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-categories/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-categories/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-categories/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-categories/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-categories/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-categories/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/password-reset/confirm',async c => {
  try {
    const { handle } = await import("./endpoints/admin/password-reset/confirm_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/password-reset/confirm","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/password-reset/request',async c => {
  try {
    const { handle } = await import("./endpoints/admin/password-reset/request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/password-reset/request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscription-plans/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-plans/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-plans/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/support/thread/messages',async c => {
  try {
    const { handle } = await import("./endpoints/admin/support/thread/messages_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/support/thread/messages","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/mobile-login/verify-otp',async c => {
  try {
    const { handle } = await import("./endpoints/auth/mobile-login/verify-otp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/mobile-login/verify-otp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/live-tests/distribute-prizes',async c => {
  try {
    const { handle } = await import("./endpoints/live-tests/distribute-prizes_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-tests/distribute-prizes","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/certificate/download',async c => {
  try {
    const { handle } = await import("./endpoints/student/certificate/download_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/certificate/download","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/certificate/generate',async c => {
  try {
    const { handle } = await import("./endpoints/student/certificate/generate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/certificate/generate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/course/mark-complete',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/mark-complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/mark-complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/editor-images/upload',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/editor-images/upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/editor-images/upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/exam-subjects/by-exam',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/exam-subjects/by-exam_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/exam-subjects/by-exam","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/duplicate',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/duplicate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/duplicate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-tests/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-tests/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-tests/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/analyze-pdf',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/analyze-pdf_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/analyze-pdf","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subject-sections/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subject-sections/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subject-sections/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/support/thread/reply',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/support/thread/reply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/support/thread/reply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/work-experiences/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/work-experiences/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/work-experiences/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/contact-submissions/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/contact-submissions/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/contact-submissions/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/custom-exam-names/merge',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/merge_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/merge","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/earnings/add-withdrawal',async c => {
  try {
    const { handle } = await import("./endpoints/admin/earnings/add-withdrawal_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/earnings/add-withdrawal","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/student-withdrawals/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/student-withdrawals/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/student-withdrawals/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscriptions/end-trial',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/end-trial_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/end-trial","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/sync-contacts-to-resend',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sync-contacts-to-resend_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sync-contacts-to-resend","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/sponsor-callback',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/sponsor-callback_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/sponsor-callback","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/test-item/instructions',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/instructions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/instructions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/ai-connections/revoke',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai-connections/revoke_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai-connections/revoke","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-lessons/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-lessons/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-lessons/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-lessons/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-lessons/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-lessons/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-lessons/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-lessons/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-lessons/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/bulk-upload',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/bulk-upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/bulk-upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/generate-ai',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/generate-ai_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/generate-ai","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/sponsor-student/check',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/sponsor-student/check_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/sponsor-student/check","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/support/thread/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/support/thread/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/support/thread/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/test-item/download-pdf',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item/download-pdf_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item/download-pdf","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-questions/bulk-delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/bulk-delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/bulk-delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-questions/bulk-export',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/bulk-export_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/bulk-export","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-preview/questions',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-preview/questions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-preview/questions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/custom-exam-names/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/custom-exam-names/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/student-bank-details/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/student-bank-details/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/student-bank-details/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/course/mark-incomplete',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/mark-incomplete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/mark-incomplete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-lessons/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-lessons/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-lessons/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-sections/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-sections/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-sections/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-sections/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-sections/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-sections/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-sections/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-sections/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-sections/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/performance/leaderboard',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/performance/leaderboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/performance/leaderboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/sponsor-student/enroll',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/sponsor-student/enroll_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/sponsor-student/enroll","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subscription/subscribe',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/subscribe_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/subscribe","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/support/thread/messages',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/support/thread/messages_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/support/thread/messages","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/test-item-subjects/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-items/bulk-create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-items/bulk-create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-items/bulk-create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/update-permissions',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/update-permissions_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/update-permissions","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/email-templates/send-test',async c => {
  try {
    const { handle } = await import("./endpoints/admin/email-templates/send-test_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/email-templates/send-test","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscription-plans/toggle',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-plans/toggle_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-plans/toggle","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscription-plans/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-plans/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-plans/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscriptions/start-trial',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/start-trial_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/start-trial","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/maintenance/approve-review-temp',async c => {
  try {
    const { handle } = await import("./endpoints/maintenance/approve-review-temp_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"maintenance/approve-review-temp","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/course/signed-video-url',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/signed-video-url_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/signed-video-url","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/test-item/start-attempt',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/start-attempt_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/start-attempt","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/ai/generate-distractors',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/ai/generate-distractors_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/ai/generate-distractors","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/course-sections/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/course-sections/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/course-sections/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/products/pdf-page-count',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/products/pdf-page-count_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/products/pdf-page-count","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subject-sections/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subject-sections/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subject-sections/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subject-sections/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subject-sections/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subject-sections/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subject-sections/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subject-sections/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subject-sections/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/tests/create-with-items',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/tests/create-with-items_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/tests/create-with-items","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/work-experiences/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/work-experiences/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/work-experiences/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/work-experiences/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/work-experiences/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/work-experiences/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/work-experiences/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/work-experiences/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/work-experiences/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/careers/delete-application',async c => {
  try {
    const { handle } = await import("./endpoints/admin/careers/delete-application_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/careers/delete-application","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/sales/contacts/bulk-assign',async c => {
  try {
    const { handle } = await import("./endpoints/admin/sales/contacts/bulk-assign_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/sales/contacts/bulk-assign","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/active-trials',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/active-trials_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/active-trials","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/trial-history',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/trial-history_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/trial-history","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/support/attachments/upload',async c => {
  try {
    const { handle } = await import("./endpoints/admin/support/attachments/upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/support/attachments/upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/verify-and-complete',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/verify-and-complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/verify-and-complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/test-item/submit-attempt',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/submit-attempt_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/submit-attempt","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/content-reviews/rejection',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/content-reviews/rejection_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/content-reviews/rejection","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/content-reviews/withdraw',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/content-reviews/withdraw_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/content-reviews/withdraw","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/editor-images/upload-url',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/editor-images/upload-url_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/editor-images/upload-url","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/sessions/sign-out-others',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/sessions/sign-out-others_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/sessions/sign-out-others","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subject-sections/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subject-sections/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subject-sections/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/payment-info',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/payment-info_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/payment-info","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reviews/approve-all',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/approve-all_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/approve-all","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/custom-exam-names/duplicates',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/duplicates_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/duplicates","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/student-bank-details/verify',async c => {
  try {
    const { handle } = await import("./endpoints/admin/student-bank-details/verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/student-bank-details/verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/student-withdrawals/process',async c => {
  try {
    const { handle } = await import("./endpoints/admin/student-withdrawals/process_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/student-withdrawals/process","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/teacher-orders',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/teacher-orders_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/teacher-orders","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/bulk-upload',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/bulk-upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/bulk-upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/assign-sections',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/assign-sections_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/assign-sections","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-item-subjects/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-item-subjects/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-item-subjects/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/search-teachers',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/search-teachers_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/search-teachers","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/subscription/callback',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/subscription/callback_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/subscription/callback","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/subscription/initiate',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/subscription/initiate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/subscription/initiate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/mandate/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/mandate/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/mandate/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/support/attachments/upload',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/support/attachments/upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/support/attachments/upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-item-subjects/reorder',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/reorder_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/reorder","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-questions/bulk-mark-review',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-questions/bulk-mark-review_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-questions/bulk-mark-review","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/ready-for-review',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/ready-for-review_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/ready-for-review","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/student-bank-details/pan-image',async c => {
  try {
    const { handle } = await import("./endpoints/admin/student-bank-details/pan-image_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/student-bank-details/pan-image","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscription-transactions/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-transactions/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-transactions/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/test-attempts/latest-results',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-attempts/latest-results_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-attempts/latest-results","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/bulk-update-marks',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/bulk-update-marks_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/bulk-update-marks","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subscription/mandate/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/mandate/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/mandate/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/import-to-test',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/import-to-test_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/import-to-test","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/question-bank/save-from-test',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/question-bank/save-from-test_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/question-bank/save-from-test","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/questions/bulk-update-timing',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/questions/bulk-update-timing_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/questions/bulk-update-timing","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/well-known/apple-app-site-association',async c => {
  try {
    const { handle } = await import("./endpoints/well-known/apple-app-site-association_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"well-known/apple-app-site-association","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/custom-exam-names/make-official',async c => {
  try {
    const { handle } = await import("./endpoints/admin/custom-exam-names/make-official_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/custom-exam-names/make-official","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/custom-page/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/custom-page/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/custom-page/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/custom-page/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/custom-page/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/custom-page/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/email-signup/verify-and-register',async c => {
  try {
    const { handle } = await import("./endpoints/auth/email-signup/verify-and-register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/email-signup/verify-and-register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/recurring/charge-mandate',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/recurring/charge-mandate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/recurring/charge-mandate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/recurring/create-mandate',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/recurring/create-mandate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/recurring/create-mandate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subscription/wallet-subscribe',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/wallet-subscribe_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/wallet-subscribe","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscription-transactions/invoice',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-transactions/invoice_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-transactions/invoice","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/mobile-signup/verify-and-register',async c => {
  try {
    const { handle } = await import("./endpoints/auth/mobile-signup/verify-and-register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/mobile-signup/verify-and-register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/test-item-subjects/bulk-create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/test-item-subjects/bulk-create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/test-item-subjects/bulk-create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/contact-submissions/update-status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/contact-submissions/update-status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/contact-submissions/update-status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/payments/backfill-failure-reasons',async c => {
  try {
    const { handle } = await import("./endpoints/admin/payments/backfill-failure-reasons_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/payments/backfill-failure-reasons","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/teachers/set-relationship-manager',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/set-relationship-manager_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/set-relationship-manager","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/recurring/mandate-callback',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/recurring/mandate-callback_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/recurring/mandate-callback","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscription-transactions/reconcile',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-transactions/reconcile_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-transactions/reconcile","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscription-transactions/invoice-zip',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-transactions/invoice-zip_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-transactions/invoice-zip","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscription-transactions/mark-failed',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscription-transactions/mark-failed_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscription-transactions/mark-failed","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/payu/subscription/verify-and-complete',async c => {
  try {
    const { handle } = await import("./endpoints/payment/payu/subscription/verify-and-complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/payu/subscription/verify-and-complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/ai-connections/revoke',async c => {
  try {
    const { handle } = await import("./endpoints/admin/ai-connections/revoke_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/ai-connections/revoke","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/products/page',async c => {
  try {
    const { handle } = await import("./endpoints/admin/products/page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/products/page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/tests/page',async c => {
  try {
    const { handle } = await import("./endpoints/admin/tests/page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/tests/page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/courses/page',async c => {
  try {
    const { handle } = await import("./endpoints/admin/courses/page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/courses/page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/creator-bonus/overview',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/creator-bonus/overview_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/creator-bonus/overview","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/creator-bonus/check',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/creator-bonus/check_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/creator-bonus/check","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reviews/bonus-claims',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/bonus-claims_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/bonus-claims","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reviews/bonus-decide',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/bonus-decide_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/bonus-decide","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/bundles/containing',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/bundles/containing_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/bundles/containing","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/reviews/external',async c => {
  try {
    const { handle } = await import("./endpoints/reviews/external_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"reviews/external","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/directory',async c => {
  try {
    const { handle } = await import("./endpoints/exams/directory_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/directory","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/by-slug',async c => {
  try {
    const { handle } = await import("./endpoints/exams/by-slug_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/by-slug","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teachers/follow',async c => {
  try {
    const { handle } = await import("./endpoints/teachers/follow_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teachers/follow","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teachers/posts',async c => {
  try {
    const { handle } = await import("./endpoints/teachers/posts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teachers/posts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teachers/posts/like',async c => {
  try {
    const { handle } = await import("./endpoints/teachers/posts/like_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teachers/posts/like","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/posts/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/posts/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/posts/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/posts/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/posts/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/posts/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/posts/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/posts/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/posts/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/create',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/organizations/mine',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/mine_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/mine","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/organizations/search',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/search_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/search","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/join-request',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/join-request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/join-request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/respond-request',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/respond-request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/respond-request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/leave',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/leave_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/leave","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/organizations/profile',async c => {
  try {
    const { handle } = await import("./endpoints/organizations/profile_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"organizations/profile","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/organizations/follow',async c => {
  try {
    const { handle } = await import("./endpoints/organizations/follow_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"organizations/follow","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/organizations/reviews',async c => {
  try {
    const { handle } = await import("./endpoints/organizations/reviews_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"organizations/reviews","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/organizations/reviews',async c => {
  try {
    const { handle } = await import("./endpoints/organizations/reviews_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"organizations/reviews","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/organizations/gallery/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/gallery/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/gallery/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/gallery/add',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/gallery/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/gallery/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/gallery/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/gallery/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/gallery/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/organizations/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/organizations/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/organizations/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/organizations/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/organizations/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/organizations/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/organizations/set-active',async c => {
  try {
    const { handle } = await import("./endpoints/admin/organizations/set-active_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/organizations/set-active","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/organizations/bulk-import',async c => {
  try {
    const { handle } = await import("./endpoints/admin/organizations/bulk-import_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/organizations/bulk-import","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/organizations/claim/options',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/claim/options_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/claim/options","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/claim/start',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/claim/start_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/claim/start","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/organizations/claim/verify',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/organizations/claim/verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/organizations/claim/verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/current-affairs/save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/current-affairs/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/current-affairs/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/current-affairs/status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/current-affairs/duplicate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/duplicate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/duplicate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/current-affairs/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/current-affairs/tags',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/tags_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/tags","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/current-affairs/slug-check',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/slug-check_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/slug-check","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/current-affairs/generate-quiz',async c => {
  try {
    const { handle } = await import("./endpoints/admin/current-affairs/generate-quiz_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/current-affairs/generate-quiz","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/current-affairs/hub',async c => {
  try {
    const { handle } = await import("./endpoints/current-affairs/hub_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"current-affairs/hub","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/current-affairs/list',async c => {
  try {
    const { handle } = await import("./endpoints/current-affairs/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"current-affairs/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/current-affairs/details',async c => {
  try {
    const { handle } = await import("./endpoints/current-affairs/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"current-affairs/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations-school',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations-school_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations-school","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations-college',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations-college_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations-college","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations-coaching',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations-coaching_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations-coaching","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations-university',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations-university_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations-university","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations-other',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations-other_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations-other","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-organizations',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-organizations_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-organizations","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-news/save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-news/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-news/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-news/status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-news/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-news/slug-check',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/slug-check_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/slug-check","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/organizations/bulk-upload',async c => {
  try {
    const { handle } = await import("./endpoints/admin/organizations/bulk-upload_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/organizations/bulk-upload","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/current-affairs/stories',async c => {
  try {
    const { handle } = await import("./endpoints/current-affairs/stories_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"current-affairs/stories","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/list',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/sidebar',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/sidebar_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/sidebar","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/details',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/promo-codes/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/promo-codes/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/promo-codes/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/promo-codes/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/promo-codes/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/promo-codes/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/promo-codes/toggle',async c => {
  try {
    const { handle } = await import("./endpoints/admin/promo-codes/toggle_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/promo-codes/toggle","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/subscription/validate-promo',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/validate-promo_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/validate-promo","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/mandates/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/mandates/retry-charge',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/retry-charge_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/retry-charge","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/mandates/revoke',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/revoke_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/revoke","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/mandates/override',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/override_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/override","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/mandates/update-admin',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/update-admin_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/update-admin","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/content-visibility/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/content-visibility/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/content-visibility/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/content-visibility/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/content-visibility/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/content-visibility/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/masterclasses/list',async c => {
  try {
    const { handle } = await import("./endpoints/masterclasses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"masterclasses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/masterclasses/get',async c => {
  try {
    const { handle } = await import("./endpoints/masterclasses/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"masterclasses/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/masterclasses/register',async c => {
  try {
    const { handle } = await import("./endpoints/masterclasses/register_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"masterclasses/register","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/masterclasses/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/masterclasses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/masterclasses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/masterclasses/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/admin/masterclasses/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/masterclasses/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/masterclasses/registrations',async c => {
  try {
    const { handle } = await import("./endpoints/admin/masterclasses/registrations_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/masterclasses/registrations","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/masterclasses/mark-attended',async c => {
  try {
    const { handle } = await import("./endpoints/admin/masterclasses/mark-attended_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/masterclasses/mark-attended","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/masterclasses/calendar',async c => {
  try {
    const { handle } = await import("./endpoints/masterclasses/calendar_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"masterclasses/calendar","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/homepage/search/teachers',async c => {
  try {
    const { handle } = await import("./endpoints/homepage/search/teachers_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"homepage/search/teachers","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reviews/exam-campaign-save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/exam-campaign-save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/exam-campaign-save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reviews/exam-campaigns',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/exam-campaigns_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/exam-campaigns","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reviews/exam-search',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/exam-search_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/exam-search","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/exams',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/exams_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/exams","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-news/exams',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-news/exams_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-news/exams","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/tmp-en-check',async c => {
  try {
    const { handle } = await import("./endpoints/tmp-en-check_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"tmp-en-check","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/glossary/save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/glossary/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/glossary/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/glossary/unpublish',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/unpublish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/unpublish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/glossary/delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/glossary/slug-check',async c => {
  try {
    const { handle } = await import("./endpoints/admin/glossary/slug-check_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/glossary/slug-check","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/glossary/list',async c => {
  try {
    const { handle } = await import("./endpoints/glossary/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"glossary/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/glossary/details',async c => {
  try {
    const { handle } = await import("./endpoints/glossary/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"glossary/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-content/custom-page/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-content/custom-page/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-content/custom-page/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/leaderboards',async c => {
  try {
    const { handle } = await import("./endpoints/student/leaderboards_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/leaderboards","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/spin-win/campaign',async c => {
  try {
    const { handle } = await import("./endpoints/spin-win/campaign_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"spin-win/campaign","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/spin-win/spin',async c => {
  try {
    const { handle } = await import("./endpoints/spin-win/spin_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"spin-win/spin","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/spin-win/claim',async c => {
  try {
    const { handle } = await import("./endpoints/spin-win/claim_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"spin-win/claim","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/spin-win/my-coupons',async c => {
  try {
    const { handle } = await import("./endpoints/spin-win/my-coupons_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"spin-win/my-coupons","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/campaigns',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/campaigns_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/campaigns","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/campaign',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/campaign_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/campaign","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/campaign-save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/campaign-save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/campaign-save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/campaign-status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/campaign-status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/campaign-status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/campaign-delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/campaign-delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/campaign-delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/reward-save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/reward-save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/reward-save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/reward-delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/reward-delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/reward-delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/probabilities',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/probabilities_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/probabilities","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/spins',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/spins_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/spins","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/coupons',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/coupons_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/coupons","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/coupon',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/coupon_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/coupon","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/spin-win/coupon-void',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/coupon-void_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/coupon-void","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/analytics',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/analytics_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/analytics","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/spin-win/export',async c => {
  try {
    const { handle } = await import("./endpoints/admin/spin-win/export_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/spin-win/export","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/spin-win/active',async c => {
  try {
    const { handle } = await import("./endpoints/spin-win/active_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"spin-win/active","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/tcoins/summary',async c => {
  try {
    const { handle } = await import("./endpoints/student/tcoins/summary_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/tcoins/summary","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/settings/tcoins',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/tcoins_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/tcoins","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/settings/tcoins',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/tcoins_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/tcoins","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/orders/promo-analytics',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/promo-analytics_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/promo-analytics","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/resources',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/resources_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/resources","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/content-views/record',async c => {
  try {
    const { handle } = await import("./endpoints/content-views/record_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"content-views/record","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/test-item/saved-attempt',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/saved-attempt_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/saved-attempt","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/test-item/save-progress',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/save-progress_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/save-progress","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/test-item/resume-attempt',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/resume-attempt_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/resume-attempt","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/test-item/discard-attempt',async c => {
  try {
    const { handle } = await import("./endpoints/student/test-item/discard-attempt_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/test-item/discard-attempt","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/account/billing-state',async c => {
  try {
    const { handle } = await import("./endpoints/account/billing-state_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/billing-state","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/search',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/search_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/search","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/summary',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/summary_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/summary","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/orders/facets',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/facets_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/facets","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/orders/export',async c => {
  try {
    const { handle } = await import("./endpoints/admin/orders/export_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/orders/export","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/govt-exams-calendar/page',async c => {
  try {
    const { handle } = await import("./endpoints/govt-exams-calendar/page_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"govt-exams-calendar/page","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/exam',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/exam_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/exam","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/exam-save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/exam-save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/exam-save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/exam-delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/exam-delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/exam-delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/exam-verify',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/exam-verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/exam-verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/exam-visibility',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/exam-visibility_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/exam-visibility","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/deadline-extend',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/deadline-extend_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/deadline-extend","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/content',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/content_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/content","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/content-save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/content-save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/content-save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/draft',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/draft_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/draft","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/meta',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/meta_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/meta","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/publish',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/log',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/log_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/log","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/log-add',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/log-add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/log-add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/log-delete',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/log-delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/log-delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/testkart-exams',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/testkart-exams_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/testkart-exams","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/testkart-pages',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/testkart-pages_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/testkart-pages","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/export',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/export_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/export","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/govt-exams-calendar/import',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/import_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/import","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/govt-exams-calendar/news-posts',async c => {
  try {
    const { handle } = await import("./endpoints/admin/govt-exams-calendar/news-posts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/govt-exams-calendar/news-posts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/cart/quote',async c => {
  try {
    const { handle } = await import("./endpoints/cart/quote_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"cart/quote","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/user/account-status',async c => {
  try {
    const { handle } = await import("./endpoints/admin/user/account-status_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/user/account-status","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/reviews/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/reviews/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/reviews/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/reviews/reply',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/reviews/reply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/reviews/reply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/user/login-links/create',async c => {
  try {
    const { handle } = await import("./endpoints/admin/user/login-links/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/user/login-links/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/user/login-links/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/user/login-links/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/user/login-links/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/user/login-links/revoke',async c => {
  try {
    const { handle } = await import("./endpoints/admin/user/login-links/revoke_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/user/login-links/revoke","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/login-link/inspect',async c => {
  try {
    const { handle } = await import("./endpoints/auth/login-link/inspect_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/login-link/inspect","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/login-link/redeem',async c => {
  try {
    const { handle } = await import("./endpoints/auth/login-link/redeem_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/login-link/redeem","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/analytics/event',async c => {
  try {
    const { handle } = await import("./endpoints/analytics/event_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"analytics/event","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/go',async c => {
  try {
    const { handle } = await import("./endpoints/go_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"go","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/webhooks/resend',async c => {
  try {
    const { handle } = await import("./endpoints/webhooks/resend_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"webhooks/resend","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/overview',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/overview_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/overview","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/autopilot/settings',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/settings_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/settings","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/autopilot/ai-test',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/ai-test_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/ai-test","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/export',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/export_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/export","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/webhooks/waplify',async c => {
  try {
    const { handle } = await import("./endpoints/webhooks/waplify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"webhooks/waplify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/marketing-consent',async c => {
  try {
    const { handle } = await import("./endpoints/student/marketing-consent_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/marketing-consent","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/marketing-consent',async c => {
  try {
    const { handle } = await import("./endpoints/student/marketing-consent_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/marketing-consent","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/__dev/autopilot-run',async c => {
  try {
    const { handle } = await import("./endpoints/__dev/autopilot-run_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"__dev/autopilot-run","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/push-token',async c => {
  try {
    const { handle } = await import("./endpoints/student/push-token_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/push-token","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/whatsapp-templates',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/whatsapp-templates_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/whatsapp-templates","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/autopilot/whatsapp-templates',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/whatsapp-templates_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/whatsapp-templates","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/__dev/autopilot-templates',async c => {
  try {
    const { handle } = await import("./endpoints/__dev/autopilot-templates_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"__dev/autopilot-templates","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/pay-link',async c => {
  try {
    const { handle } = await import("./endpoints/student/pay-link_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/pay-link","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/pay-link/info',async c => {
  try {
    const { handle } = await import("./endpoints/pay-link/info_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"pay-link/info","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/pay-link/redirect',async c => {
  try {
    const { handle } = await import("./endpoints/pay-link/redirect_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"pay-link/redirect","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/ledger',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/ledger_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/ledger","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-lessons/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/mentorship/availability/get',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/availability/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/availability/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/mentorship/availability/set',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/availability/set_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/availability/set","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/mentorship/blocked-dates/add',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/blocked-dates/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/blocked-dates/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/mentorship/blocked-dates/delete',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/blocked-dates/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/blocked-dates/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/slots',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/slots_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/slots","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/bookings/create',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/bookings/create_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/bookings/create","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/bookings/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/bookings/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/bookings/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/bookings/reschedule',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/bookings/reschedule_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/bookings/reschedule","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/bookings/list',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/bookings/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/bookings/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/teacher-offerings',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/teacher-offerings_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/teacher-offerings","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/group-lessons/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/group-lessons/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/group-lessons/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/group-lessons/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/group-lessons/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/group-lessons/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/group-lessons/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/group-lessons/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/group-lessons/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/group-lessons/roster',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/group-lessons/roster_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/group-lessons/roster","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/group-lessons/remove-participant',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/group-lessons/remove-participant_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/group-lessons/remove-participant","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/group-lessons/list',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/group-lessons/get',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/group-lessons/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/group-lessons/enroll',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/enroll_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/enroll","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/group-lessons/unenroll',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/unenroll_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/unenroll","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/classroom/details',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/details_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/details","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/join',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/join_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/join","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/leave',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/leave_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/leave","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/chat/send',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/chat/send_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/chat/send","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/classroom/chat/list',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/chat/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/chat/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/classroom/materials/list',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/materials/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/materials/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/materials/add',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/materials/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/materials/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/materials/delete',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/materials/delete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/materials/delete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/complete',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/complete_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/complete","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/review',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/review_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/review","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/mentorship/notes/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/notes/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/notes/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/mentorship/notes/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/notes/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/notes/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/group-lessons/my-enrollments',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/group-lessons/my-enrollments_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/group-lessons/my-enrollments","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/mentorship/rate',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/rate_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/rate","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/mentorship/rate',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/rate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/rate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/experts/list',async c => {
  try {
    const { handle } = await import("./endpoints/experts/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"experts/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/settings/tcoins/grants',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/tcoins/grants_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/tcoins/grants","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/settings/tcoins/grants',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/tcoins/grants_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/tcoins/grants","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-teaching/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-teaching/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-teaching/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-teaching/video',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-teaching/video_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-teaching/video","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-teaching/apply',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-teaching/apply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-teaching/apply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/teachers/live-teaching/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/live-teaching/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/live-teaching/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/teachers/live-teaching/decide',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/live-teaching/decide_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/live-teaching/decide","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/operations',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/operations_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/operations","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/journey',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/journey_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/journey","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/profile/sessions',async c => {
  try {
    const { handle } = await import("./endpoints/admin/profile/sessions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/profile/sessions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/profile/sessions/terminate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/profile/sessions/terminate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/profile/sessions/terminate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/admins/sessions',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/sessions_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/sessions","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/sessions/terminate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/sessions/terminate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/sessions/terminate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/admins/impersonate',async c => {
  try {
    const { handle } = await import("./endpoints/admin/admins/impersonate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/admins/impersonate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/profile/stop-impersonating',async c => {
  try {
    const { handle } = await import("./endpoints/admin/profile/stop-impersonating_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/profile/stop-impersonating","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/cashfree/verify',async c => {
  try {
    const { handle } = await import("./endpoints/payment/cashfree/verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/cashfree/verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/cashfree/webhook',async c => {
  try {
    const { handle } = await import("./endpoints/payment/cashfree/webhook_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/cashfree/webhook","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/packages/checkout',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/checkout_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/checkout","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/packages/verify',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/verify_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/verify","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/packages/list',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/packages/update',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/packages/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/packages/pay-now',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/packages/pay-now_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/packages/pay-now","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/credits/schedule',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/credits/schedule_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/credits/schedule","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/credits/release',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/credits/release_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/credits/release","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/bookings/report',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/bookings/report_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/bookings/report","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/cashfree/subscription-webhook',async c => {
  try {
    const { handle } = await import("./endpoints/payment/cashfree/subscription-webhook_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/cashfree/subscription-webhook","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-lessons/issues',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/issues_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/issues","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-lessons/resolve-issue',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/resolve-issue_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/resolve-issue","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/mentorship/packages',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/mentorship/packages_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/mentorship/packages","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-teaching/withdraw',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-teaching/withdraw_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-teaching/withdraw","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/cashfree/redirect',async c => {
  try {
    const { handle } = await import("./endpoints/payment/cashfree/redirect_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/cashfree/redirect","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-lessons/calendar',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/calendar_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/calendar","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-lessons/teachers',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/teachers_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/teachers","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-lessons/bookings',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/bookings_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/bookings","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-lessons/session',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/session_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/session","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/content-reports/submit',async c => {
  try {
    const { handle } = await import("./endpoints/content-reports/submit_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"content-reports/submit","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reports/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reports/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reports/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reports/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reports/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reports/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/content-reports/reporter',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reports/reporter_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reports/reporter","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-lessons/outcome',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/outcome_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/outcome","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-lessons/attendance',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-lessons/attendance_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-lessons/attendance","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/orders/retry-payment',async c => {
  try {
    const { handle } = await import("./endpoints/orders/retry-payment_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"orders/retry-payment","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-courses/get',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/upsert',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/upsert_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/upsert","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/syllabus',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/syllabus_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/syllabus","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/classes/add',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/classes/add_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/classes/add","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/classes/update',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/classes/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/classes/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/classes/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/classes/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/classes/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/publish',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/publish_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/publish","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/live-courses/students',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/students_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/students","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-courses/attendance',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-courses/attendance_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-courses/attendance","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-courses/get',async c => {
  try {
    const { handle } = await import("./endpoints/live-courses/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-courses/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/live-courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/live-courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/live-courses/purchase',async c => {
  try {
    const { handle } = await import("./endpoints/live-courses/purchase_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-courses/purchase","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/live-courses/refund',async c => {
  try {
    const { handle } = await import("./endpoints/live-courses/refund_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"live-courses/refund","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/live-courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/student/live-courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/live-courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/daily-engine',async c => {
  try {
    const { handle } = await import("./endpoints/daily-engine_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"daily-engine","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-courses/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-courses/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-courses/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-courses/get',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-courses/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-courses/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/live-courses/action',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-courses/action_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-courses/action","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/experts/subjects',async c => {
  try {
    const { handle } = await import("./endpoints/experts/subjects_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"experts/subjects","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/price-history/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/price-history/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/price-history/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/price-history/product',async c => {
  try {
    const { handle } = await import("./endpoints/admin/price-history/product_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/price-history/product","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/withdrawal/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/student/withdrawal/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/withdrawal/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/withdrawal/cancel',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/withdrawal/cancel_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/withdrawal/cancel","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-courses/classes',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-courses/classes_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-courses/classes","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/live-courses/enrollments',async c => {
  try {
    const { handle } = await import("./endpoints/admin/live-courses/enrollments_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/live-courses/enrollments","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/promo-codes/reactivate',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/promo-codes/reactivate_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/promo-codes/reactivate","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/mentorship/classroom/whiteboard/get',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/whiteboard/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/whiteboard/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/classroom/whiteboard/save',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/classroom/whiteboard/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/classroom/whiteboard/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/mentorship/credits/schedule-many',async c => {
  try {
    const { handle } = await import("./endpoints/mentorship/credits/schedule-many_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"mentorship/credits/schedule-many","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/copy-variants',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/copy-variants_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/copy-variants","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/autopilot/copy-variants',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/copy-variants_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/copy-variants","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/live-teaching/contact',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/live-teaching/contact_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/live-teaching/contact","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/auth/account-choice',async c => {
  try {
    const { handle } = await import("./endpoints/auth/account-choice_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"auth/account-choice","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/mandates/send-notice',async c => {
  try {
    const { handle } = await import("./endpoints/admin/mandates/send-notice_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/mandates/send-notice","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/billing',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/billing_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/billing","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/billing-history',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/billing-history_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/billing-history","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/teachers/insights',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/insights_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/insights","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/account/communication-preferences',async c => {
  try {
    const { handle } = await import("./endpoints/account/communication-preferences_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/communication-preferences","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/account/communication-preferences',async c => {
  try {
    const { handle } = await import("./endpoints/account/communication-preferences_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/communication-preferences","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/latest',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/latest_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/latest","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/sitemap-news',async c => {
  try {
    const { handle } = await import("./endpoints/sitemap-news_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"sitemap-news","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/rss',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/rss_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/rss","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/payments/cashfree-recon',async c => {
  try {
    const { handle } = await import("./endpoints/admin/payments/cashfree-recon_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/payments/cashfree-recon","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/payments/cashfree-recon-sync',async c => {
  try {
    const { handle } = await import("./endpoints/admin/payments/cashfree-recon-sync_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/payments/cashfree-recon-sync","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/payments/cashfree-order',async c => {
  try {
    const { handle } = await import("./endpoints/admin/payments/cashfree-order_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/payments/cashfree-order","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/finance/cashfree-payouts',async c => {
  try {
    const { handle } = await import("./endpoints/admin/finance/cashfree-payouts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/finance/cashfree-payouts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/payment/cashfree/return',async c => {
  try {
    const { handle } = await import("./endpoints/payment/cashfree/return_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/cashfree/return","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/settings/payment-gateway',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/payment-gateway_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/payment-gateway","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/settings/payment-gateway',async c => {
  try {
    const { handle } = await import("./endpoints/admin/settings/payment-gateway_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/settings/payment-gateway","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exams/educators',async c => {
  try {
    const { handle } = await import("./endpoints/exams/educators_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exams/educators","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/shop/note-text',async c => {
  try {
    const { handle } = await import("./endpoints/shop/note-text_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"shop/note-text","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/profile/occupation',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/profile/occupation_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/profile/occupation","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/access-plans/get',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/access-plans/get_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/access-plans/get","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/access-plans/save',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/access-plans/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/access-plans/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/access-plans/item',async c => {
  try {
    const { handle } = await import("./endpoints/access-plans/item_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"access-plans/item","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exams/featured-educators/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/featured-educators/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/featured-educators/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exams/featured-educators/save',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exams/featured-educators/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exams/featured-educators/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/account/whatsapp-number',async c => {
  try {
    const { handle } = await import("./endpoints/account/whatsapp-number_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"account/whatsapp-number","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/teachers/follower-count',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/follower-count_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/follower-count","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/teachers/follower-count',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/follower-count_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/follower-count","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/featured-resources/save',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/featured-resources/save_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/featured-resources/save","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/catalogue/featured',async c => {
  try {
    const { handle } = await import("./endpoints/catalogue/featured_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"catalogue/featured","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/featured-listings/picks',async c => {
  try {
    const { handle } = await import("./endpoints/admin/featured-listings/picks_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/featured-listings/picks","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/featured-listings/picks',async c => {
  try {
    const { handle } = await import("./endpoints/admin/featured-listings/picks_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/featured-listings/picks","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/featured-listings/search',async c => {
  try {
    const { handle } = await import("./endpoints/admin/featured-listings/search_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/featured-listings/search","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/autopilot/channel-stats',async c => {
  try {
    const { handle } = await import("./endpoints/admin/autopilot/channel-stats_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/autopilot/channel-stats","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/creator-bonus/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/creator-bonus/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/creator-bonus/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/content-reviews/creator-bonus-toggle',async c => {
  try {
    const { handle } = await import("./endpoints/admin/content-reviews/creator-bonus-toggle_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/content-reviews/creator-bonus-toggle","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/search/intents',async c => {
  try {
    const { handle } = await import("./endpoints/search/intents_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"search/intents","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/search/results',async c => {
  try {
    const { handle } = await import("./endpoints/search/results_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"search/results","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/shop/download-request',async c => {
  try {
    const { handle } = await import("./endpoints/student/shop/download-request_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/shop/download-request","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/download-requests',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/download-requests_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/download-requests","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/download-requests/decide',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/download-requests/decide_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/download-requests/decide","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/upload/report-failure',async c => {
  try {
    const { handle } = await import("./endpoints/upload/report-failure_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"upload/report-failure","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/payment/free-order/return',async c => {
  try {
    const { handle } = await import("./endpoints/payment/free-order/return_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"payment/free-order/return","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/subscription/usage',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/subscription/usage_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/subscription/usage","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/teacher/business-application/status',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/business-application/status_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/business-application/status","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/teacher/business-application/apply',async c => {
  try {
    const { handle } = await import("./endpoints/teacher/business-application/apply_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"teacher/business-application/apply","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/business-applications/list',async c => {
  try {
    const { handle } = await import("./endpoints/admin/business-applications/list_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/business-applications/list","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/business-applications/update',async c => {
  try {
    const { handle } = await import("./endpoints/admin/business-applications/update_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/business-applications/update","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/teachers/plan-limits',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/plan-limits_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/plan-limits","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/teachers/plan-limits',async c => {
  try {
    const { handle } = await import("./endpoints/admin/teachers/plan-limits_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/teachers/plan-limits","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/affiliate/visit',async c => {
  try {
    const { handle } = await import("./endpoints/affiliate/visit_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"affiliate/visit","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/affiliate/link',async c => {
  try {
    const { handle } = await import("./endpoints/student/affiliate/link_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/affiliate/link","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/affiliate/dashboard',async c => {
  try {
    const { handle } = await import("./endpoints/student/affiliate/dashboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/affiliate/dashboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/student/affiliate/rewards',async c => {
  try {
    const { handle } = await import("./endpoints/student/affiliate/rewards_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/affiliate/rewards","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/affiliates/dashboard',async c => {
  try {
    const { handle } = await import("./endpoints/admin/affiliates/dashboard_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/affiliates/dashboard","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/subscriptions/intro-offers',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/intro-offers_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/intro-offers","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscriptions/intro-offer-grant',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/intro-offer-grant_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/intro-offer-grant","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/subscriptions/intro-offer-revoke',async c => {
  try {
    const { handle } = await import("./endpoints/admin/subscriptions/intro-offer-revoke_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/subscriptions/intro-offer-revoke","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/platform-scripts',async c => {
  try {
    const { handle } = await import("./endpoints/platform-scripts_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"platform-scripts","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/homepage/exam-spotlights',async c => {
  try {
    const { handle } = await import("./endpoints/homepage/exam-spotlights_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"homepage/exam-spotlights","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/admin/exam-spotlights/config',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-spotlights/config_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-spotlights/config","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/admin/exam-spotlights/config',async c => {
  try {
    const { handle } = await import("./endpoints/admin/exam-spotlights/config_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"admin/exam-spotlights/config","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.get('_api/exam-news/recommendations',async c => {
  try {
    const { handle } = await import("./endpoints/exam-news/recommendations_GET.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"exam-news/recommendations","method":"GET"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.post('_api/student/course/download',async c => {
  try {
    const { handle } = await import("./endpoints/student/course/download_POST.js");
    let request = c.req.raw;
    const response = await ((req) => __floot_withMiddleware(["endpoints/_middleware.js"], {"route":"student/course/download","method":"POST"}, req, handle))(request);
    if (!(response instanceof Response) && response.constructor.name !== "Response") {
      return c.text("Invalid response format. handle should always return a Response object." + response.constructor.name, 500);
    }
    return response;
  } catch (e) {
    console.error(e);
    return c.text("Error loading endpoint code " + e.message,  500)
  }
})
app.use("/*", serveStatic({ root: "./static" }));
app.use('/*', serveStatic({ root: './dist' }))
app.get("*", async (c, next) => {
  const p = c.req.path;
  if (p.startsWith("/_api")) {
    return next();
  }
  return serveStatic({ path: "./dist/index.html" })(c, next);
});
serve({ fetch: app.fetch, port: 3333 });
console.log("Running at http://localhost:3333")
      