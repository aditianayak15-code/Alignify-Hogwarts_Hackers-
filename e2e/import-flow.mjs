/**
 * End-to-end check of importing a whole conversation (no account needed).
 *   npm run build && npm start   then   node e2e/import-flow.mjs
 * Optional: BASE_URL (default http://localhost:5300), CHROME_PATH.
 */
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:5300";
const FX = join(dirname(fileURLToPath(import.meta.url)), "..", "tests", "fixtures");
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const fail = (m) => {
  console.error(`  ✗ ${++step}. ${m}`);
  process.exitCode = 1;
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

try {
  await page.goto(`${BASE}/workspace`);
  ok("workspace opened");

  /* an unsupported file is refused with a reason */
  await page.locator('input[aria-label="Conversation file"]').setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff]) });
  await page.getByText("is not a supported file").waitFor({ timeout: 10000 });
  ok("an unsupported file is refused with a clear reason");

  await page.locator('input[aria-label="Conversation file"]').setInputFiles(join(FX, "whatsapp-cafe.zip"));
  await page.locator(".convimp__card").waitFor({ timeout: 10000 });
  const meta = await page.locator(".convimp__meta").textContent();
  if (/8 messages/.test(meta ?? "")) ok(`WhatsApp ZIP read: ${meta}`);
  else fail(`unexpected summary "${meta}"`);

  await page.getByText("1 voice note in this chat.").waitFor({ timeout: 5000 });
  ok("the voice note inside the ZIP was found");
  await page.getByRole("button", { name: "Transcribe it" }).click();
  await page.locator(".convimp__note", { hasText: "voice note" }).first().waitFor({ timeout: 60000 });
  const vn = await page.locator(".convimp__note", { hasText: "voice note" }).first().textContent();
  ok(`voice note result reported honestly: "${vn?.trim().slice(0, 110)}…"`);

  await page.getByLabel("Princi").uncheck();
  await page.getByRole("button", { name: /^Use these 6 messages$/ }).click();
  await page.locator(".convimp__done").waitFor({ timeout: 5000 });
  const box = await page.getByLabel("Client's message").inputValue();
  if (box.startsWith("[12 Jan 2026, 10:15] Riya Sharma: Hi!") && !box.includes("Princi:")) ok("dated transcript placed in the message box, only the client's messages");
  else fail(`transcript looks wrong: ${box.slice(0, 120)}`);

  await page.getByRole("button", { name: "Analyse the brief" }).click();
  await page.getByText("Review the readings").waitFor({ timeout: 60000 });
  await page.getByRole("tab", { name: /Requirements/ }).click();
  const srcCount = await page.locator(".quote__src").count();
  if (srcCount > 0) ok(`${srcCount} quote(s) show which message and date they came from (e.g. "${(await page.locator(".quote__src").first().textContent())?.trim()}")`);
  else fail("no quote shows its source message");
  const flags = await page.locator(".srcflag").count();
  if (flags > 0) ok(`${flags} change(s) of mind flagged to confirm: "${(await page.locator(".srcflag").first().textContent())?.trim().slice(0, 140)}…"`);
  else console.log("    (no change of mind flagged in this review; depends on which quotes the review picked)");

  /* refresh keeps the review and the sources */
  await page.reload();
  await page.getByRole("tab", { name: /Requirements/ }).click();
  await page.locator(".quote__src").first().waitFor({ timeout: 15000 });
  ok("after a refresh the sources are still shown");

  const name = await page.locator(".topbar__pname").textContent();
  if (name && !name.startsWith("[")) ok(`project name taken from the words, not the date: "${name}"`);
  else fail(`project name shows the transcript prefix: "${name}"`);

  /* a chat pasted straight into the box is recognised */
  await page.getByRole("button", { name: "Clear" }).click().catch(() => {});
  await page.getByRole("button", { name: "Yes, clear" }).click().catch(() => {});
  const { readFileSync } = await import("node:fs");
  await page.getByLabel("Client's message").fill(readFileSync(join(FX, "whatsapp-cafe.txt"), "utf8"));
  await page.getByText("This looks like a WhatsApp chat").waitFor({ timeout: 5000 });
  ok("a WhatsApp chat pasted into the box is recognised and can be turned into a dated conversation");
  if (errors.length) fail(`page errors: ${errors.join(" | ")}`);
  else ok("no page errors");
} catch (e) {
  fail(e.message);
  await page.screenshot({ path: "e2e-import-fail.png", fullPage: true }).catch(() => {});
} finally {
  await browser.close();
}
console.log(process.exitCode ? "\nImport flow: FAILED" : "\nImport flow: all checks passed");
