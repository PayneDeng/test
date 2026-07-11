import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("defines the personnel management product shell", async () => {
  const [page, layout, dashboard, styles] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/layout.tsx", root), "utf8"),
    readFile(new URL("app/components/personnel-dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(layout, /<html lang=["']zh-CN["']/);
  assert.match(layout, /人事簿｜人员信息管理/);
  assert.match(page, /人员档案/);
  assert.match(dashboard, /新增人员/);
  assert.match(dashboard, /搜索姓名、编号、手机或邮箱/);
  assert.match(styles, /\.personnel-app/);
  assert.doesNotMatch(
    `${page}\n${layout}\n${dashboard}`,
    /codex-preview|Your site is taking shape|SkeletonPreview/i,
  );
});

test("wires the two-table D1 model and client CRUD surface", async () => {
  const [page, layout, dashboard, schema, hosting, packageJson, previewFiles] =
    await Promise.all([
      readFile(new URL("app/page.tsx", root), "utf8"),
      readFile(new URL("app/layout.tsx", root), "utf8"),
      readFile(new URL("app/components/personnel-dashboard.tsx", root), "utf8"),
      readFile(new URL("db/schema.ts", root), "utf8"),
      readFile(new URL(".openai/hosting.json", root), "utf8"),
      readFile(new URL("package.json", root), "utf8"),
      readdir(new URL("app/_sites-preview/", root)),
    ]);

  assert.match(page, /PersonnelDashboard/);
  assert.match(layout, /generateMetadata/);
  assert.match(layout, /\/og\.png/);
  assert.match(dashboard, /fetch\(`?\/api\/personnel/);
  assert.match(dashboard, /["']PATCH["']/);
  assert.match(dashboard, /method:\s*["']DELETE["']/);
  assert.match(schema, /sqliteTable\(\s*["']personnel["']/);
  assert.match(schema, /sqliteTable\(\s*["']personnel_contacts["']/);
  assert.match(schema, /onDelete:\s*["']cascade["']/);
  const hostingConfig = JSON.parse(hosting);
  assert.equal(hostingConfig.d1, "DB");
  assert.equal(hostingConfig.r2, null);
  assert.match(hostingConfig.project_id, /^appgprj_/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  assert.deepEqual(previewFiles, []);
});
