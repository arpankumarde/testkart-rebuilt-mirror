// mcpTeacherToolDefs pulls in the teacher endpoints, which refuse to load without a JWT secret, so
// the module is imported once a placeholder secret is set.
type TeacherToolDefsModule = typeof import("./mcpTeacherToolDefs");
type TeacherActionsModule = typeof import("./mcpTeacherActions");

const HINTS = ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"] as const;
const GENERIC_TOOLS = ["teacher_actions", "teacher_action_schema", "teacher_read", "teacher_write"];

describe("teacher MCP tool definitions", () => {
  let defs: TeacherToolDefsModule;
  let actions: TeacherActionsModule;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    defs = await import("./mcpTeacherToolDefs");
    actions = await import("./mcpTeacherActions");
  });

  const tools = () => defs.buildTeacherToolDefinitions();
  const tool = (name: string) => {
    const found = tools().find((candidate) => candidate.name === name);
    if (!found) throw new Error(`missing tool ${name}`);
    return found;
  };

  it("gives every tool a title and explicit boolean hints", () => {
    for (const definition of tools()) {
      const annotations = definition.annotations ?? {};
      expect(typeof definition.title).withContext(definition.name).toBe("string");
      expect(annotations.title).withContext(definition.name).toBe(definition.title);
      for (const hint of HINTS) {
        expect(typeof annotations[hint]).withContext(`${definition.name}.${hint}`).toBe("boolean");
      }
      if (annotations.readOnlyHint) {
        expect(annotations.destructiveHint).withContext(definition.name).toBe(false);
      }
    }
  });

  it("exposes one valid, uniquely named tool per action and no generic dispatchers", () => {
    const names = tools().map((definition) => definition.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThan(100);
    for (const name of names) {
      expect(/^[a-z0-9_]{1,64}$/.test(name)).withContext(name).toBe(true);
    }
    for (const generic of GENERIC_TOOLS) expect(names).not.toContain(generic);
    for (const definition of tools()) {
      expect(definition.inputSchema.type).withContext(definition.name).toBe("object");
    }
  });

  it("maps tool names back to their actions", () => {
    expect(defs.teacherActionForTool("teacher_tests_list")).toBe("tests/list");
    expect(defs.teacherActionForTool("teacher_live_test_publish")).toBe("live-test/publish");
    expect(defs.teacherActionForTool("teacher_live_tests_publish")).toBeNull();
    expect(defs.teacherActionForTool("teacher_discount_codes_deactivate")).toBe("promo-codes/delete");
    expect(defs.teacherActionForTool("teacher_promo_codes_delete")).toBeNull();
    expect(defs.teacherActionForTool("teacher_subscription_cancel")).toBeNull();
    expect(defs.teacherActionForTool("teacher_questions_generate_ai")).toBeNull();
    expect(defs.teacherActionForTool("teacher_ai_rewrite")).toBeNull();
    expect(defs.teacherActionForTool("teacher_products_analyze_pdf")).toBeNull();
    expect(defs.teacherActionForTool("teacher_whoami")).toBeNull();
  });

  it("keeps promotional wording out of tool names", () => {
    for (const definition of tools()) {
      expect(definition.name.includes("promo")).withContext(definition.name).toBe(false);
    }
    expect(tool("teacher_discount_codes_deactivate").title).toBe("Discount codes deactivate");
  });

  it("leaves cash prize setup to the website", () => {
    for (const name of ["teacher_live_tests_create", "teacher_live_tests_update"]) {
      const properties = tool(name).inputSchema.properties as Record<string, unknown>;
      expect(properties.hasPrizes).withContext(name).toBeUndefined();
      expect(properties.prizeTiers).withContext(name).toBeUndefined();
      expect(properties.title).withContext(name).toBeDefined();
    }
    for (const name of [
      "teacher_live_tests_create",
      "teacher_live_tests_update",
      "teacher_live_tests_duplicate",
      "teacher_live_test_publish",
    ]) {
      expect(tool(name).description).withContext(name).toContain("cash prizes");
      expect(tool(name).description).withContext(name).not.toContain("pays nothing");
    }
  });

  it("classifies reads, drafts, additive writes and destructive writes", () => {
    expect(tool("teacher_tests_list").annotations).toEqual(
      jasmine.objectContaining({ readOnlyHint: true, destructiveHint: false, openWorldHint: false })
    );
    expect(tool("teacher_products_pdf_page_count").annotations).toEqual(
      jasmine.objectContaining({ readOnlyHint: true, destructiveHint: false, openWorldHint: true })
    );
    expect(tool("teacher_questions_create").annotations).toEqual(
      jasmine.objectContaining({ readOnlyHint: false, destructiveHint: false, idempotentHint: false })
    );
    expect(tool("teacher_courses_update").annotations).toEqual(
      jasmine.objectContaining({ readOnlyHint: false, destructiveHint: true, idempotentHint: true })
    );
    expect(tool("teacher_trash_delete").annotations).toEqual(
      jasmine.objectContaining({ readOnlyHint: false, destructiveHint: true })
    );
  });

  it("moves no money: withdrawals are read-only", () => {
    expect(defs.teacherActionForTool("teacher_withdrawal_request")).toBeNull();
    expect(actions.BLOCKED_ACTIONS["withdrawal/request"]).toBeDefined();
    const moneyTools = tools().filter((definition) => /withdraw|payout|wallet/.test(definition.name));
    expect(moneyTools.map((definition) => definition.name)).toEqual(["teacher_withdrawal_list"]);
    expect(tool("teacher_withdrawal_list").annotations?.readOnlyHint).toBe(true);
    expect(defs.TEACHER_SERVER_INSTRUCTIONS).not.toContain("teacher_withdrawal_request");
  });

  it("never exposes bank account, UPI or PAN details", () => {
    const names = tools().map((definition) => definition.name);
    expect(names.filter((name) => name.includes("bank_details"))).toEqual([]);
    expect(defs.teacherActionForTool("teacher_bank_details")).toBeNull();
    expect(defs.teacherActionForTool("teacher_bank_details_add")).toBeNull();
    for (const definition of tools()) {
      const schema = JSON.stringify(definition.inputSchema).toLowerCase();
      for (const field of ["pannumber", "ifsc", "accountnumber", "upiid"]) {
        expect(schema.includes(field)).withContext(`${definition.name} ${field}`).toBe(false);
      }
    }
    expect(defs.TEACHER_SERVER_INSTRUCTIONS).not.toContain("teacher_bank_details");
  });

  it("asks for no credentials, payment, tax or government ID fields", () => {
    const sensitiveField =
      /"(password|temppassword|otp|pan|pannumber|pancard|panimage|aadhaar\w*|gstin|ifsc|accountnumber|upiid|vpa|cardnumber|cvv)"\s*:/i;
    for (const definition of tools()) {
      expect(sensitiveField.test(JSON.stringify(definition.inputSchema))).withContext(definition.name).toBe(false);
    }
    expect(defs.teacherActionForTool("teacher_subscription_wallet_subscribe")).toBeNull();
    expect(actions.BLOCKED_ACTIONS["subscription/wallet-subscribe"]).toBeDefined();
  });

  it("strips credentials, payment, identity and contact fields from results", () => {
    const joinedAt = new Date("2026-11-01T00:00:00Z");
    const redacted = actions.redactSensitive({
      newUserCreated: true,
      temporaryPassword: "TKABC123",
      payuData: { key: "k", hash: "h" },
      user: { name: "Asha", phoneNumber: "9876543210", email: "a@example.com", maskedPhone: "98******10" },
      students: [{ student_name: "Ravi", student_email: "r@example.com", student_mobile: "9123456780", joinedAt }],
      transactions: [{ amount: 499, clientIp: "1.2.3.4", clientUserAgent: "UA", panNumber: "ABCDE1234F", ifsc: "X" }],
    }) as Record<string, any>;
    expect(redacted).toEqual({
      newUserCreated: true,
      user: { name: "Asha", maskedPhone: "98******10" },
      students: [{ student_name: "Ravi", joinedAt }],
      transactions: [{ amount: 499 }],
    });
    expect(redacted.students[0].joinedAt instanceof Date).toBe(true);
  });

  it("marks marketplace and public profile writes as open world", () => {
    for (const name of [
      "teacher_bundles_create",
      "teacher_courses_create",
      "teacher_live_tests_create",
      "teacher_live_tests_update",
      "teacher_profile_update",
      "teacher_tests_create",
      "teacher_tests_create_with_items",
      "teacher_work_experiences_create",
      "teacher_work_experiences_update",
    ]) {
      expect(tool(name).annotations?.openWorldHint).withContext(name).toBe(true);
    }
  });

  it("keeps tool descriptions to what the tool does", () => {
    for (const definition of tools()) {
      const text = definition.description;
      expect(/teacher_[a-z]/.test(text)).withContext(`${definition.name} names a tool`).toBe(false);
      expect(/(?<![\w/-])[a-z-]+\/[a-z-]+(?![\w/-])/.test(text)).withContext(`${definition.name} names an action`).toBe(false);
      expect(/\b(only after|only when|you set|before the first|should call|call again|use the returned)\b/i.test(text))
        .withContext(`${definition.name} instructs the model`)
        .toBe(false);
      const confirm = (definition.inputSchema.properties as Record<string, { description?: string }> | undefined)?.confirm;
      if (confirm) expect(confirm.description).withContext(definition.name).toBe("Must be true for the change to run.");
    }
  });

  it("adds a confirm argument only to tools that need it", () => {
    const properties = (name: string) => tool(name).inputSchema.properties as Record<string, unknown>;
    expect(properties("teacher_courses_delete").confirm).toBeDefined();
    expect(properties("teacher_subscription_subscribe").confirm).toBeDefined();
    expect(properties("teacher_courses_update").confirm).toBeUndefined();
  });

  it("names only exposed tools in the server instructions", () => {
    const names = new Set(tools().map((definition) => definition.name));
    const mentioned = defs.TEACHER_SERVER_INSTRUCTIONS.match(/teacher_[a-z0-9_]+\*?/g) ?? [];
    expect(mentioned.length).toBeGreaterThan(10);
    for (const name of mentioned) {
      const known = name.endsWith("*")
        ? [...names].some((candidate) => candidate.startsWith(name.slice(0, -1)))
        : names.has(name);
      expect(known).withContext(name).toBe(true);
    }
    for (const generic of GENERIC_TOOLS) {
      expect(defs.TEACHER_SERVER_INSTRUCTIONS).not.toContain(generic);
    }
  });
});
