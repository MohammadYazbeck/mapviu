import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, after } from "node:test";
import sharp from "sharp";

const root = mkdtempSync(path.join(tmpdir(), "mapivu-reports-"));
process.env.DATABASE_PATH = path.join(root, "reports.sqlite");
process.env.UPLOADS_PATH = root;
const { db } = await import("../src/lib/db");
const { changeReportStatus, listReports, pendingReports, reportScreenshot, submitReport, ReportError } =
  await import("../src/lib/report-service");
after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
db.exec("CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, email TEXT, loginPhone TEXT)");
for (const name of ["001_foundation", "007_broker_profile", "021_support_reports"]) {
  db.exec(readFileSync(path.join("migrations", name + ".sql"), "utf8"));
}
db.exec(`
  INSERT INTO user VALUES ('admin','Admin','admin@example.test',NULL), ('broker','Broker','broker@example.test',NULL);
  INSERT INTO platform_roles (user_id, role) VALUES ('admin', 'super_admin');
  INSERT INTO broker_organizations (id, name, status) VALUES ('org', 'Office', 'active');
  INSERT INTO broker_memberships (user_id, organization_id, role) VALUES ('broker', 'org', 'owner');
`);
const png = await sharp({ create: { width: 30, height: 50, channels: 3, background: "green" } }).png().toBuffer();
function report() {
  const form = new FormData();
  form.set("category", "technical");
  form.set("description", " Login problem ");
  return form;
}

test("only brokers submit valid reports and only admins read them", async () => {
  await assert.rejects(submitReport("admin", report()), ReportError);
  const form = report();
  form.set("category", "__proto__");
  await assert.rejects(submitReport("broker", form), ReportError);
  form.set("category", "other");
  form.set("description", "   ");
  await assert.rejects(submitReport("broker", form), ReportError);
  form.set("description", "Problem");
  form.append("screenshot", new File(["not an image"], "file.png", { type: "image/png" }));
  await assert.rejects(submitReport("broker", form), ReportError);
  form.set("screenshot", new File([png], "file.png", { type: "image/png" }));
  form.append("screenshot", new File([png], "file2.png", { type: "image/png" }));
  await assert.rejects(submitReport("broker", form), ReportError);
  assert.equal(pendingReports("admin"), 0);
  const id = await submitReport("broker", report());
  assert.equal(await reportScreenshot("admin", id), null);
  assert.throws(() => listReports("broker", "pending", 1), ReportError);
  assert.throws(() => pendingReports("broker"), ReportError);
  assert.throws(() => changeReportStatus("broker", id, 1, "resolved"), ReportError);
  assert.throws(() => changeReportStatus("admin", id, 1, "unexpected"), ReportError);
  changeReportStatus("admin", id, 1, "resolved");
});

for (const status of ["resolved", "declined"] as const) {
  test(status + " removes both file and reference; reopening never restores them", async () => {
    const form = report();
    form.set("screenshot", new File([png], "file.png", { type: "image/png" }));
    const id = await submitReport("broker", form);
    const before = pendingReports("admin");
    const directory = path.join(root, "reports");
    assert.equal(readdirSync(directory).length, 1);
    await assert.rejects(reportScreenshot("broker", id), ReportError);
    assert.equal((await sharp((await reportScreenshot("admin", id))!).metadata()).format, "webp");
    const row = listReports("admin", "pending", 1).find(r => r.id === id)!;
    assert.equal(row.email, "broker@example.test");
    assert.equal(row.description, "Login problem");
    assert.equal(row.attached, 1);
    changeReportStatus("admin", id, row.version, status);
    assert.equal(pendingReports("admin"), before - 1);
    assert.equal(readdirSync(directory).length, 0);
    assert.equal(await reportScreenshot("admin", id), null);
    assert.equal(listReports("admin", status, 1).find(r => r.id === id)?.attached, 0);
    assert.throws(() => changeReportStatus("admin", id, row.version, "pending"), ReportError);
    changeReportStatus("admin", id, row.version + 1, "pending");
    assert.equal(pendingReports("admin"), before);
    assert.equal(await reportScreenshot("admin", id), null);
    assert.equal(listReports("admin", "pending", 1).find(r => r.id === id)?.description, row.description);
  });
}
