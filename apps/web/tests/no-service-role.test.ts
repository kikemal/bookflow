import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = path.resolve(import.meta.dirname, "..");
const forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY"];

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".next") {
      continue;
    }

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath)));
      continue;
    }

    if (fullPath.endsWith(`${path.sep}tests${path.sep}no-service-role.test.ts`)) {
      continue;
    }

    if (
      /\.(ts|tsx|js|mjs|css|json|md)$/.test(entry.name) ||
      entry.name.startsWith(".env")
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("frontend secret handling", () => {
  it("never references the Supabase service-role key", async () => {
    const files = await collectFiles(webRoot);
    const offenders: string[] = [];

    for (const file of files) {
      const contents = await readFile(file, "utf8");
      if (forbidden.some((value) => contents.includes(value))) {
        offenders.push(path.relative(webRoot, file));
      }
    }

    expect(offenders).toEqual([]);
  });
});
