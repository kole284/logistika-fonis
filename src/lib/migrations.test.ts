import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard for the rule "existing data in the database is not touched": every
 * migration may only create and change objects inside "public-logistika".
 * From `public` it may only read (inside function bodies and policies).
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

  it("never uses CREATE OR REPLACE, DROP, TRUNCATE, UPDATE or DELETE FROM", () => {
    expect(sql).not.toMatch(/\bcreate\s+or\s+replace\b/i);
    expect(sql).not.toMatch(/\bdrop\s+/i);
    expect(sql).not.toMatch(/\btruncate\b/i);
    expect(sql).not.toMatch(/^\s*update\s+/im);
    expect(sql).not.toMatch(/\bdelete\s+from\b/i);
  });

  it("creates, alters and inserts only inside public-logistika", () => {
    const targets = [
      ...sql.matchAll(
        /\b(?:create\s+(?:unique\s+)?(?:table|function|index\s+\w+\s+on|trigger\s+\w+[\s\S]*?\son)|alter\s+table|insert\s+into|create\s+policy\s+\w+\s+on|grant\s+[\w\s,]+\s+on\s+(?:function|all\s+tables\s+in\s+schema|schema)|revoke\s+[\w\s,]+\s+on\s+(?:function|schema))\s+("?[\w-]+"?)/gi,
      ),
    ].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(target).toBe(SCHEMA);
  });

  it("creates no schema other than public-logistika", () => {
    for (const m of sql.matchAll(/\bcreate\s+schema\s+("?[\w-]+"?)/gi)) expect(m[1]).toBe(SCHEMA);
  });
});
