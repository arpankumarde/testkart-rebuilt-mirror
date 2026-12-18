/**
 * The admin MCP connector, at /_api/mcp/admin. Transport and OAuth live in helpers/mcpServer and
 * helpers/mcpOauth; this file maps tool calls onto the admin endpoints.
 */

import type { McpAccess } from "../../helpers/mcpOauth";
import {
  contentReviewDecisionBody,
  describeMcpScope,
  isMcpDestructive,
  McpPolicyError,
  supportReplyBody,
} from "../../helpers/mcpPolicy";
import { handleMcpRequest } from "../../helpers/mcpServer";
import { buildWriteBody } from "../../helpers/mcpContentDrafts";
import {
  buildToolDefinitions,
  SERVER_INSTRUCTIONS,
  SERVER_NAME,
  SERVER_VERSION,
  TOOL_WRITE_ROUTES,
} from "../../helpers/mcpToolDefs";
import {
  callRead,
  callWrite,
  listPermittedReadRoutes,
  loadAdmin,
  McpToolError,
} from "../../helpers/mcpTools";
import { ADMIN_MODULES } from "../../helpers/adminPermissions";
import {
  callContentEdit,
  describeContentEditAction,
  editableContentTypes,
  listContentEditActions,
} from "../../helpers/mcpAdminContentEdit";

async function listTools(access: McpAccess) {
  if (access.audience !== "admin") return buildToolDefinitions([]);
  try {
    const admin = await loadAdmin(access.adminId);
    return buildToolDefinitions(admin.permissions ?? []);
  } catch {
    // Inactive or removed admins still get whoami, which explains the problem.
    return buildToolDefinitions([]);
  }
}

async function callTool(
  access: McpAccess,
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  if (access.audience !== "admin") {
    throw new McpToolError("This connector only accepts admin tokens.");
  }
  const { adminId } = access;

  if (name === "testkart_whoami") {
    const admin = await loadAdmin(adminId);
    const held = new Set<string>(admin.permissions ?? []);
    return {
      admin,
      access: ADMIN_MODULES.filter((m) => held.has(m.key)).map((m) => `${m.group}: ${m.label}`),
      readablePaths: listPermittedReadRoutes(admin.permissions ?? []),
      editableContentTypes: editableContentTypes(admin.permissions ?? []),
      scope: describeMcpScope(),
    };
  }

  if (name === "testkart_read") {
    const path = args.path;
    if (typeof path !== "string") throw new McpToolError("path is required.");
    const query = (args.query ?? undefined) as
      | Record<string, string | number | boolean>
      | undefined;
    return callRead(adminId, path, query);
  }

  if (name === "content_edit_actions") {
    return typeof args.action === "string" && args.action
      ? describeContentEditAction(adminId, args.type, args.action)
      : listContentEditActions(adminId, args.type);
  }

  if (name === "content_edit") {
    const { id, action, input } = args;
    if (typeof id !== "number" || !Number.isInteger(id) || id < 1) throw new McpToolError("id is required.");
    if (typeof action !== "string" || !action) throw new McpToolError("action is required.");
    if (input !== undefined && input !== null && (typeof input !== "object" || Array.isArray(input))) {
      throw new McpToolError("input must be an object.");
    }
    return callContentEdit(
      adminId,
      args.type,
      id,
      action,
      (input ?? undefined) as Record<string, unknown> | undefined,
      args.confirm === true
    );
  }

  const routeKey = TOOL_WRITE_ROUTES[name];
  if (!routeKey) throw new McpToolError(`Unknown tool "${name}".`);

  // Strip the confirmation flag - it gates the call here and is not part of the endpoint contract.
  const { confirm, ...body } = args as { confirm?: unknown } & Record<string, unknown>;

  if (isMcpDestructive(routeKey) && confirm !== true) {
    throw new McpPolicyError(
      `Refused: ${name} permanently deletes a record. Show the user exactly what will be deleted, ` +
        "then call again with confirm: true once they approve."
    );
  }

  if (routeKey === "admin/blog/comments/moderate" && body.action === "delete" && confirm !== true) {
    throw new McpPolicyError(
      'Refused: action "delete" permanently removes the comment. Show it to the user and pass ' +
        'confirm: true once they approve, or use "reject" to hide it instead.'
    );
  }

  if (routeKey === "admin/content-reviews/review") {
    const decision = contentReviewDecisionBody(body);
    const result = await callWrite(adminId, routeKey, decision);
    console.log(`Admin ${adminId} chose ${decision.action} for content review ${decision.reviewId} via MCP`);
    return result;
  }

  if (routeKey === "admin/support/thread/reply") {
    const reply = supportReplyBody(body);
    const result = await callWrite(adminId, routeKey, reply);
    console.log(`Admin ${adminId} replied to support thread ${reply.threadId} via MCP`);
    return result;
  }

  const payload = await buildWriteBody(routeKey, body, adminId, (path, query) => callRead(adminId, path, query));
  return callWrite(adminId, routeKey, payload);
}

export async function handle(request: Request) {
  return handleMcpRequest(request, {
    audience: "admin",
    name: SERVER_NAME,
    version: SERVER_VERSION,
    instructions: SERVER_INSTRUCTIONS,
    listTools,
    callTool,
  });
}