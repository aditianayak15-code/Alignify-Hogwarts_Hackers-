# Alignify — Settle It Before You Build It

Alignify helps freelancers, agencies and their clients agree on a project **before** work starts, and keeps that agreement honest while the work is delivered and paid for. It finds what is clear, unclear or missing in a client's request, lets both sides answer the open points independently, turns what they agree into a versioned brief, and tracks milestones, approvals and payments against it.

**Live:** https://alignify-hogwarts-hackers.vercel.app

## 🎯 Problem we solve

Clients rarely send a complete brief. A message like *"We need a modern website, ready soon, budget is flexible"* hides the decisions that matter: what is delivered, how many pages, the real deadline, the real budget. The developer guesses, the guess is wrong, and the project ends in rework, scope creep and arguments about money.

## 🆕 What's new in Round 3

These are the three improvements we committed to in Round 2.

### 1. Shared project room, with accounts and cloud sync
- Sign in with email and password (Google sign-in is built in and turns on once it is configured in Supabase).
- While signed in, the open project saves itself to your account and opens on any device. **Account → Move to my account** uploads projects that were only in this browser, in one click.
- On **Ask the client**, **Open the project room** creates an invite link. The client signs in once and, on their phone, answers the questions, reads the agreement as you write it, confirms each version or asks a question, and approves deliveries. Everything appears on your side **live**, with their name and time.
- Your locked answers stay hidden from the client until they have answered that same question themselves ("Not decided yet" doesn't count). This is enforced by the database, not by the page.
- The client's words are written by the client only. You can read them but cannot change them (also enforced by the database).
- Every answer, confirmation, approval and change is stored with who and when, and shown in the room's activity feed.
- Without an account, everything still works in the browser, and the one-off client link from Round 2 is still there.

### 2. Milestones, delivery proof and payment tracking, linked to the agreed brief
- An optional advance plus paid milestones, each linked to the agreed requirements (R-01…).
- The payment plan is saved inside the agreement version, so the client confirms scope and money together. If an amount, title or date changes afterwards, the page says it must be confirmed again.
- Each milestone moves *Planned → In progress → Delivered → Approved / Changes requested*. Add proof (link and note). In the project room the client approves or asks for changes from their phone, with name, time and note. A new delivery needs a new decision.
- Mark invoices, and record part or full payments with a reference (for example a UPI reference). Unpaid invoices past the agreed terms show as **Overdue**.
- Approved scope changes can be priced as new milestones.
- **Project record**: the original request, requirements, every agreement version and who confirmed it, milestones, proof, approvals (and how they were given), payments, scope changes and the full history. Export as .md or print.
- Tracking only: no money moves through Alignify.

### 3. Import whole conversations
- **Import a file** on the review page accepts:
  - a WhatsApp **Export chat** file (.txt), or the .zip "with media", whose **voice notes** can be transcribed;
  - an email thread, as an .eml file or pasted text;
  - a **PDF** (read page by page) or a **Word** (.docx) brief.
- A chat or thread pasted straight into the message box is recognised too.
- You choose whose messages to include. The conversation becomes a dated transcript, one message per line, which is what gets reviewed.
- Every quote shows **which message and date it came from** (for example *Riya Sharma · 15 Jan 2026, 11:45 · message 5*).
- **The latest answer wins.** When the client changed their mind (different amounts, numbers or dates, a yes that became a no, or "actually… instead…"), both messages are shown, the older one crossed out. The decision is flagged *Changed their mind? Confirm it with the client* and is never silently decided.
- Long chats keep the newest messages and say how many older ones were left out. Media that cannot be read, and voice notes that could not be transcribed, are listed and left out. Nothing is guessed.

## 🧩 How it works

The steps are shown at the top of every page:

1. **Add the message.** Paste it, import a whole conversation, or record the call. Recordings are transcribed by Gemini as spoken (English, Hindi or Hinglish; never translated).
2. **Review.** 11 decisions are checked: deliverable, scope and pages, deadline, budget, definition of done, content, revisions, audience, look and feel, references, and tools. Each is labelled **Confirmed**, **Unclear** or **Missing**, with a one-line reason and the client's exact words.
3. **Ask the client.** Lock your own answers privately, then invite the client to the project room (or send a one-off link). Answers are compared automatically: **Match**, **Partial**, **Conflict** or **No clear answer**.
4. **Sign off.** A point only counts as agreed when both sides have committed to it.
5. **Plan, quote and final brief.** Agreed points become a build plan, an hours estimate and an editable, printable brief. Open points stay *To be confirmed* and out of the price.

Also included: agreement versions, a scope check for new requests, the Brief Stress Test (possible future disputes), a readiness report, contradiction warnings, a deliverables checklist, **My projects** with backups, and a permanent project history.

## ⚖️ How labels are decided

The AI never chooses a label. It only suggests quotes from the message and possible readings. Fixed rules in `lib/labels.ts` decide:

| Label | Rule |
|---|---|
| **Missing** | No exact words from the client cover this point |
| **Unclear** | It is mentioned, but contains a vague word (soon, modern, flexible…), fits more than one answer, or gives no usable answer |
| **Confirmed** | It is mentioned, exactly one answer fits, and there is no vague word |

Every quote is checked against the original text (`lib/quotes.ts`), so the AI cannot invent what the client said. Without Gemini, a rule-based review (`lib/backup.ts`) uses the same labelling rules, and the page says why.

## 🏗️ Architecture

```
Browser (Next.js 16, React 19)                 Next.js API routes (server)              External
──────────────────────────────                 ───────────────────────────              ────────
Paste / import / record ─────────────────────▶ /api/analyze, /api/transcribe ─────────▶ Google Gemini
  lib/conversation.ts, lib/readers.ts            Zod-validated replies, quotes checked
  (WhatsApp, email, PDF, Word read in browser)   rule-based backup if AI unavailable
Rules decide labels (lib/labels.ts)
Project state: components/ProjectProvider.tsx ── localStorage (alignify.v1.*), works signed out
          │
          ▼ signed in: components/CloudSync.tsx
Supabase (Postgres + Auth + Realtime), protected by row-level security
  projects        full project, owner only
  project_shared  only what the client may see (questions, agreement versions, milestones)
  client_answers / confirmations   written by the client only; append-only confirmations
  dev_answers     your locked answers; a client sees one only after answering that question
  project_members, invites, events (activity feed)
          │ live changes (Realtime)
          ▼
Client's phone: /join?code=… → /room?p=…  (answers, agreement confirmation, delivery approval)
```

| Decision | Why |
|---|---|
| The AI suggests quotes; fixed rules choose labels | Assumptions must never look like facts. Rules are testable. |
| Supabase with row-level security for the room | Privacy rules (hidden answers, the client's words that can't be edited) are enforced by the database, not by the page. The publishable key in the browser is safe because of this. Tested in `supabase/tests/rls_check.sql`. |
| A separate `project_shared` table | The client never receives the freelancer's full project, only what is meant for them. |
| Local-first, cloud optional | The app keeps working signed out, offline from Supabase, or without Supabase set up. |
| Conversations become a dated transcript | One format for every source; each quote keeps its position, so its message and date are always known. |
| Payments are tracked only | Real payments need a gateway, KYC and legal terms. Tracking is honest about what is done. |

## 🔒 Security and privacy

- **Keys:** the Gemini key stays on the server. The Supabase URL and publishable key are public by design; access is decided by row-level security. No secrets are committed (`.env*.local` is git-ignored).
- **Who can see what:**
  - A stranger cannot read any project, even with its id.
  - A client sees only the shared part of rooms they joined.
  - An invite works for 14 days and can be turned off. People can be removed from a room; their past answers stay in the record.
- **Signed out:** projects stay in this browser only. One-off links carry their data after the `#`, which browsers never send to a server.
- **Not e-signatures:** a confirmation or approval is a record of name, time and version, not an electronic signature or a legal contract.
- **Voice:** recordings and voice notes are sent once to Gemini to be written down, and are not stored.

## 🛠️ Tools and technologies

| Area | Tools |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, CSS; three.js / React Three Fiber, GSAP and Lenis on the landing page |
| Backend | Next.js API routes: `analyze`, `compare`, `transcribe`, `tidy`, `scope`, `disputes`, `ai-status` |
| Database, auth, live updates | Supabase: Postgres with row-level security, Auth, Realtime (`@supabase/supabase-js`) |
| AI | Google Gemini (`gemini-3.5-flash-lite` with fallback models), Zod validation |
| Files | PDF via `unpdf`; Word and WhatsApp ZIP read in the browser with a small ZIP reader |
| Tests | Vitest (unit), Playwright (browser end-to-end), SQL row-level security check |
| Hosting | Vercel |

## 🤖 AI tools disclosure

- **Google Gemini API** powers the review, answer comparison and transcription inside the app.
- **Claude (Anthropic)** wrote a large share of the code with us, from our specifications and decisions, including the Round 3 work: the project room and its database rules, milestones and approvals in the room, and conversation import. It also wrote most of the automated tests and helped draft this README.
- **Manus** generated an early version of the frontend UI.
- **ChatGPT** helped us brainstorm the solution.
- **NotebookLM** helped with research and documentation.

## 👩‍💻 Team: Hogwarts_Hackers

- **Aditi Nayak:** frontend development, UI/UX design, user experience.
- **Princi Srivastava (team leader):** backend development, research, documentation, technical architecture.

## ▶️ Run it locally

You need **Node.js 20 or later**.

```bash
git clone https://github.com/aditianayak15-code/Alignify-Hogwarts_Hackers-.git
cd Alignify-Hogwarts_Hackers-
npm install
cp .env.example .env.local     # Windows PowerShell: Copy-Item .env.example .env.local
npm run dev                    # http://localhost:5300
```

With an empty `.env.local`, the whole app works in the browser: the review uses the rule-based backup, and accounts and the project room say they are not set up. To turn everything on, fill in `.env.local`:

| Variable | What it turns on |
|---|---|
| `GEMINI_API_KEY` | AI review, answer comparison and voice transcription. Server-only; never prefix it with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Accounts, cloud projects and the project room. |
| `NEXT_PUBLIC_AUTH_GOOGLE=1` | Shows "Continue with Google". Set it only after Google is enabled in Supabase. |

Check Gemini at http://localhost:5300/api/ai-status.

### Your own Supabase project (optional)

1. Create a project at supabase.com.
2. In the SQL editor, run the files in `supabase/migrations/` in name order.
3. Run `supabase/tests/rls_check.sql`. It should print `all room checks passed` and leaves no data behind.
4. Copy the project URL and publishable key into `.env.local`.
5. For a demo where anyone can sign up straight away, open **Authentication** → the **Email** provider and turn off **Confirm email**.

## 🧪 Tests

```bash
npm test            # 86 unit tests (Vitest)
npm run typecheck
npm run build
npm start           # in a second terminal, then:
npm run test:e2e    # browser end-to-end checks (Playwright)
```

- **Unit tests** cover: labels, quotes, links, voice, contradictions, scope check, stress test, readiness, backups, and payment states and commitments. They also cover conversation import: WhatsApp Android and iPhone formats, ZIP with voice notes, email threads, PDF, Word, sources and change-of-mind.
- **`e2e/import-flow.mjs`** imports a WhatsApp ZIP, filters senders and tries the voice note. It then reviews the chat and checks that quotes show their source and date, that a change of mind is flagged, and that everything survives a refresh.
- **`e2e/room-flow.mjs`** uses two real accounts in two separate browsers (one phone-sized). It covers:
  - invite and join;
  - private answers staying hidden until the client answers;
  - live answers and comparison;
  - refresh, and double-tapping Save;
  - agreement and payment plan confirmation;
  - delivery proof, a change request, re-delivery and approval;
  - invoice and a UPI payment, and the project record.

  It needs `E2E_FREELANCER_EMAIL`, `E2E_FREELANCER_PASSWORD`, `E2E_CLIENT_EMAIL` and `E2E_CLIENT_PASSWORD`. If Playwright's own browser isn't installed, set `CHROME_PATH` to an installed Chrome.

## ⚠️ Known limitations

- Signed out, projects live in one browser (use the backup file to move them). The project room needs an account.
- Voice notes and recordings need a Gemini key. Without one, they are listed as not transcribed and left out.
- Change-of-mind detection compares the quotes the review picked. A change it doesn't quote can't be flagged. It always asks you to confirm and never decides alone.
- Very long chats are cut to the newest 12,000 characters, with a note saying how many messages were left out.
- Scanned PDFs (images) have no text to read; paste the text instead.
- Payments are tracked, not processed. Confirmations and approvals are records, not legal e-signatures.

## 🗺️ Roadmap

- WhatsApp Business API and Gmail connections, so conversations arrive without exporting.
- UPI payment links and payment reminders through a licensed payment gateway.
- Roles for agencies (several team members on one project) and more than one client per room.
- Email and push notifications for new answers, approvals and overdue invoices.
- Proper e-signature on agreement versions through a certified signing provider.
- Hindi interface and more Indian languages for the client room.
