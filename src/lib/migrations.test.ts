import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard for the rule "existing data in the database is not touched": every
 * migration may only create and change objects inside "public-logistika".
 * From `public` it may only read (inside function bodies and policies).
 * DROP is allowed only for our own functions, indexes, triggers, policies
 * and columns/constraints of our own tables, never for a table or a schema.
 */
const DIR = join(process.cwd(), "docs/migrations");
const SCHEMA = '"public-logistika"';
const files = readdirSync(DIR).filter((f) => f.endsWith(".sql"));

/** SQL without comments and without function bodies ($$ … $$), where reads of `public` live. */
function statements(sql: string): string {
  return sql
    .replace(/--.*$/gm, "")
    .replace(/\$\$[\s\S]*?\$\$/g, "$$$$");
}

describe.each(files)("%s", (file) => {
  const sql = statements(readFileSync(join(DIR, file), "utf8"));

  it("never uses TRUNCATE or UPDATE", () => {
    expect(sql).not.toMatch(/\btruncate\b/i);
    expect(sql).not.toMatch(/^\s*update\s+/im);
  });

  it("uses CREATE OR REPLACE and DELETE FROM only on public-logistika", () => {
    for (const m of sql.matchAll(/\bcreate\s+or\s+replace\s+(\w+)\s+("?[\w-]+"?)/gi)) {
      expect(m[1].toLowerCase(), m[0]).toBe("function");
      expect(m[2], m[0]).toBe(SCHEMA);
    }
    for (const m of sql.matchAll(/\bdelete\s+from\s+("?[\w-]+"?)/gi)) expect(m[1], m[0]).toBe(SCHEMA);
  });

  it("creates, alters and inserts only inside public-logistika", () => {
    const targets = [
      ...sql.matchAll(
        /\b(?:create\s+(?:unique\s+)?(?:table|function|index\s+\w+\s+on|trigger\s+\w+[\s\S]*?\son)|alter\s+table|insert\s+into|(?:create|alter)\s+policy\s+\w+\s+on|grant\s+[\w\s,]+\s+on\s+(?:function|all\s+tables\s+in\s+schema|schema)|grant\s+[\w\s,]+\s+on|revoke\s+[\w\s,]+\s+on\s+(?:function|schema))\s+("?[\w-]+"?)/gi,
      ),
    ].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(target).toBe(SCHEMA);
  });

  it("drops only our own objects, never a table or a schema", () => {
    expect(sql).not.toMatch(/\bdrop\s+(?:table|schema|view|role|database)\b/i);
    for (const statement of sql.split(";")) {
      if (!/\bdrop\b/i.test(statement)) continue;
      const own =
        new RegExp(`^\\s*alter\\s+table\\s+${SCHEMA}\\.`, "i").test(statement) ||
        new RegExp(`^\\s*drop\\s+(?:function|index)\\s+${SCHEMA}\\.`, "i").test(statement) ||
        new RegExp(`^\\s*drop\\s+(?:trigger|policy)\\s+\\w+\\s+on\\s+${SCHEMA}\\.`, "i").test(statement);
      expect(own, statement.trim()).toBe(true);
    }
  });

  it("creates no schema other than public-logistika", () => {
    for (const m of sql.matchAll(/\bcreate\s+schema\s+("?[\w-]+"?)/gi)) expect(m[1]).toBe(SCHEMA);
  });
});
