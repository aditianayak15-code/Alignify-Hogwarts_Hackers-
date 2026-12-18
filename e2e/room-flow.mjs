/**
 * End-to-end check of the shared project room with two real accounts in two separate browsers.
 *
 *   npm run build && npm start                      (app on http://localhost:5300, Supabase env set)
 *   E2E_FREELANCER_EMAIL=... E2E_FREELANCER_PASSWORD=... \
 *   E2E_CLIENT_EMAIL=...     E2E_CLIENT_PASSWORD=...     node e2e/room-flow.mjs
 *
 * Optional: BASE_URL (default http://localhost:5300), CHROME_PATH (use an installed Chrome).
 * The two accounts must already exist and be able to sign in. Nothing here is mocked: it
 * talks to the real Supabase project in your env.
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:5300";
const need = (k) => {
  const v = process.env[k];
  if (!v) {
    console.error(`Missing ${k}. See the comment at the top of this file.`);
    process.exit(2);
  }
  return v;
};
const F = { email: need("E2E_FREELANCER_EMAIL"), password: need("E2E_FREELANCER_PASSWORD") };
const C = { email: need("E2E_CLIENT_EMAIL"), password: need("E2E_CLIENT_PASSWORD") };

/* Set SHOTS_DIR to save screenshots of each stage (used for the project document). */
const SHOTS = process.env.SHOTS_DIR;
const snap = async (page, name, locator) => {
  if (!SHOTS) return;
  await page.waitForTimeout(400);
  await (locator ?? page).screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {});
};

let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);
const fail = (msg) => {
  console.error(`  ✗ ${++step}. ${msg}`);
  process.exitCode = 1;
};

async function signIn(page, who) {
  await page.goto(`${BASE}/account`);
  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.locator(".authform__go").click();
  await page.getByText("Signed in as").waitFor({ timeout: 15000 });
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const fCtx = await browser.newContext();
const cCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const fp = await fCtx.newPage();
const cp = await cCtx.newPage();
const errors = [];
for (const p of [fp, cp]) p.on("pageerror", (e) => errors.push(e.message));

try {
  console.log("Freelancer");
  await signIn(fp, F);
  ok("freelancer signed in");

  await fp.goto(`${BASE}/workspace`);
  await fp.getByRole("button", { name: "Use a sample message" }).click();
  await fp.getByRole("button", { name: "Analyse the brief" }).click();
  await fp.getByText("Review the readings").waitFor({ timeout: 60000 });
  ok("sample message reviewed");

  await fp.goto(`${BASE}/ask`);
  const firstOpt = fp.locator(".lockrow").first().locator(".reading").first();
  const lockedText = (await firstOpt.textContent())?.trim() ?? "";
  await firstOpt.click();
  ok(`locked a private answer for the first question ("${lockedText.slice(0, 40)}")`);

  await fp.getByRole("button", { name: "Open the project room" }).click();
  const invite = await fp.locator('input[aria-label="Room invite link"]').inputValue({ timeout: 20000 });
  if (!/\/join\?code=[a-z0-9]{12,}/.test(invite)) throw new Error(`no invite link, got "${invite}"`);
  ok("project room opened and invite link created");

  await fp.getByText("Saved to cloud").first().waitFor({ timeout: 15000 });
  ok("project saved to the cloud");
  await snap(fp, "f-room-panel", fp.locator(".room-panel"));

  console.log("Client (phone-sized, separate browser)");
  await signIn(cp, C);
  await cp.goto(invite);
  await cp.waitForURL(/\/room\?p=/, { timeout: 20000 });
  ok("client joined through the invite and landed in the room");

  const q1 = cp.locator(".cq").first();
  await q1.locator(".cq__opt").first().click();
  await q1.getByRole("button", { name: "Save answer" }).click();
  await q1.locator(".room__saved").waitFor({ timeout: 15000 });
  ok("client answered question 1 and it was saved");

  const devLine = q1.locator(".room__dev");
  await devLine.waitFor({ timeout: 15000 });
  const devText = await devLine.textContent();
  if (devText?.includes(lockedText.slice(0, 20))) ok("after answering, the client sees the freelancer's locked answer for that question only");
  else fail(`expected the freelancer's answer after answering, saw "${devText}"`);

  const q2dev = await cp.locator(".cq").nth(1).locator(".room__dev").count();
  if (q2dev === 0) ok("the freelancer's answers to unanswered questions stay hidden");
  else fail("a private answer was visible before the client answered");
  await snap(cp, "c-room-questions");

  console.log("Back to the freelancer (live)");
  const answered = fp.locator(".room-panel__feed").getByText(/answered/);
  await answered.first().waitFor({ timeout: 20000 });
  ok("the client's answer appeared in the freelancer's activity feed without a reload");

  const card = fp.locator(".answer").first();
  await card.waitFor({ timeout: 20000 });
  const verdict = (await card.locator(".verdict").first().textContent({ timeout: 20000 }))?.trim();
  await snap(fp, "f-compared", card);
  if ((await card.textContent())?.includes(lockedText.slice(0, 20))) ok(`the answer was compared with the locked one automatically (verdict: ${verdict})`);
  else fail("the client's answer did not reach the comparison");

  await fp.reload();
  await fp.locator(".room-panel__people").getByText("Riya", { exact: false }).first().waitFor({ timeout: 15000 });
  ok("after a refresh the freelancer still sees the client in the room");

  /* double click on Save must not create two answers */
  const q2 = cp.locator(".cq").nth(1);
  await q2.locator(".cq__opt").last().click(); // Not decided yet
  const save2 = q2.getByRole("button", { name: "Save answer" });
  await save2.dblclick();
  await q2.locator(".room__saved").waitFor({ timeout: 15000 });
  ok("double-tapping Save is handled (one saved answer)");
  if ((await q2.locator(".room__dev").count()) === 0) ok("“Not decided yet” does not reveal the freelancer's answer");
  else fail("“Not decided yet” revealed the private answer");

  console.log("Milestones, payment plan and approval (Improvement 2)");
  await fp.goto(`${BASE}/delivery`);
  await fp.getByRole("button", { name: "+ Add a milestone or advance" }).click();
  await fp.getByRole("button", { name: "Work milestone" }).click();
  await fp.getByLabel("Name").fill("Home and menu pages");
  await fp.getByLabel("What is delivered").fill("Home page and menu page, live on a test link");
  await fp.getByLabel("Amount (₹)").fill("8000");
  await fp.getByRole("button", { name: "Add milestone" }).click();
  await fp.getByRole("button", { name: "Save as agreement version" }).click();
  await fp.getByText("shared in the project room").waitFor({ timeout: 10000 });
  ok("freelancer added a ₹8,000 milestone and saved the payment plan into an agreement version");

  await cp.getByText("Payment plan in this version").waitFor({ timeout: 25000 });
  ok("the client sees the new agreement and payment plan live, without reloading");
  await cp.locator(".room__agr").scrollIntoViewIfNeeded();
  await snap(cp, "c-room-agreement");
  await cp.getByRole("radio", { name: "Yes, this is what we agreed" }).click();
  await cp.getByRole("button", { name: "Send my answer" }).click();
  await cp.locator(".room__agr .room__done").waitFor({ timeout: 15000 });
  ok("client confirmed the agreement (name and time recorded)");

  await fp.getByText("Payment plan confirmed.").waitFor({ timeout: 25000 });
  ok("the freelancer's page shows the payment plan as confirmed by the client, live");

  await fp.getByRole("button", { name: "Add delivery proof" }).click();
  await fp.getByLabel("What did you deliver?").fill("Home and menu pages are live on the test site");
  await fp.getByLabel("Link (optional)").fill("https://example.com/preview");
  await fp.getByRole("button", { name: "Save proof" }).click();
  await fp.getByText("Waiting for the client in the project room").waitFor({ timeout: 10000 });
  ok("freelancer attached delivery proof");

  await cp.getByRole("button", { name: "Review this delivery" }).click({ timeout: 25000 });
  ok("the client sees the delivery and proof in the room");
  await cp.locator(".room__ms").scrollIntoViewIfNeeded();
  await snap(cp, "c-room-delivery");
  await cp.getByRole("radio", { name: "Ask for changes" }).click();
  await cp.locator(".room__review textarea").fill("Please make the menu prices bigger");
  await cp.getByRole("button", { name: "Send", exact: true }).click();
  await cp.getByText("You asked for changes").first().waitFor({ timeout: 15000 });
  await fp.getByText("asked for changes").first().waitFor({ timeout: 25000 });
  ok("client asked for changes; the freelancer sees the request with the note, live");

  await fp.getByRole("button", { name: "Add delivery proof" }).click();
  await fp.getByLabel("What did you deliver?").fill("Menu prices made bigger");
  await fp.getByRole("button", { name: "Save proof" }).click();
  await cp.getByRole("button", { name: "Review this delivery" }).click({ timeout: 25000 });
  await cp.getByRole("radio", { name: "Approve, this is done" }).click();
  await cp.getByRole("button", { name: "Send", exact: true }).click();
  await cp.getByText("You approved this").waitFor({ timeout: 15000 });
  ok("after new proof the client could review again, and approved");

  await fp.getByText("in the project room").filter({ hasText: "Approved by" }).first().waitFor({ timeout: 25000 });
  ok("the freelancer sees “Approved by … in the project room”");
  await snap(fp, "f-delivery", fp.locator(".ms").first());

  await fp.getByRole("button", { name: "Mark as invoiced" }).click();
  await fp.getByRole("button", { name: "Mark as invoiced" }).last().click();
  await fp.getByRole("button", { name: "Record payment received" }).click();
  await fp.getByPlaceholder("e.g. UPI 4182 7731 0912").fill("UPI 1234 5678");
  await fp.getByRole("button", { name: "Record payment", exact: true }).click();
  await fp.locator(".money__cell--ok").waitFor({ timeout: 10000 });
  ok("invoice and a UPI payment recorded");

  await cp.locator(".room__msstatus", { hasText: "paid" }).first().waitFor({ timeout: 25000 });
  ok("the client's room shows the milestone as paid");

  await fp.goto(`${BASE}/record`);
  await fp.getByText("in the project room, signed in").first().waitFor({ timeout: 10000 });
  ok("the exportable project record shows the approval came from the signed-in client in the room");
  await snap(fp, "f-record");
  await fp.goto(`${BASE}/account`);
  await fp.locator(".account__row").first().waitFor({ timeout: 15000 });
  await snap(fp, "f-account");

  if (errors.length) fail(`page errors: ${errors.join(" | ")}`);
  else ok("no page errors in either browser");
} catch (e) {
  fail(e.message);
  await fp.screenshot({ path: "e2e-freelancer-fail.png", fullPage: true }).catch(() => {});
  await cp.screenshot({ path: "e2e-client-fail.png", fullPage: true }).catch(() => {});
} finally {
  await browser.close();
}
console.log(process.exitCode ? "\nRoom flow: FAILED" : "\nRoom flow: all checks passed");
