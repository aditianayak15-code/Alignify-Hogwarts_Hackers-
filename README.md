# Alignify — Settle It Before You Build It

Alignify helps freelancers, agencies and their clients agree on a project **before** any work starts. It finds what is clear, unclear or missing in a client's request, lets both sides answer the open points independently, and turns what they agree into a signed project brief.


## 🎯 Problem We Aim to Solve

Clients rarely send a complete brief. A message like *"We need a modern website, ready soon, budget is flexible"* hides the decisions that matter most: what is delivered, how many pages, the real deadline, the real budget. The developer guesses, the guess is wrong, and the project ends in rework, scope creep and arguments about money.

## 🧩 How It Works

Alignify guides you through five steps, shown at the top of every page.

1. **Add the message.** Paste the client's message, or record the call. Gemini listens to the recording and writes it exactly as spoken: English, Hindi or Hinglish, detected automatically and never translated. Chrome and Edge also show the words live while you speak.
2. **Review.** Alignify checks 11 decisions (deliverable, scope and pages, deadline, budget, definition of done, content, revisions, audience, look and feel, references, tools and integrations) and labels each one **Confirmed**, **Unclear** or **Missing**, with a one-line reason.
3. **Ask the client.**
   - The developer locks their own answer for each open point. This stays private.
   - The developer sends the client **one link** (WhatsApp, email or copy).
   - The client answers on their phone. They can pick an option, write their own answer, or say "Not decided yet". They never see the developer's answers, so neither side influences the other.
   - The client confirms their answers and sends back a reply link. Alignify compares both sides automatically: **Match**, **Partial**, **Conflict** or **No clear answer**.
4. **Sign off.** A point only counts as agreed when **both sides** have committed: the client confirmed their answer, and the developer clicks **Confirm agreement** or **Accept client's answer**.
5. **Plan, quote and final brief.** Agreed points become a build plan, an hours estimate and a printable brief (**Print / Save as PDF**) with signature lines. Open points stay listed as "Still to confirm" and are kept out of the price.

6. **Agreement versions.** Save what is agreed as version 1, then send it to the client to review and confirm. The client's name and the time are recorded. Saved versions never change; any later change creates a new version.
7. **Scope check.** When the client asks for something new, paste their message on the **Scope** page. Alignify compares it with the saved agreement and marks each request as *Already agreed*, *Clarification*, *Correction*, *Change to agreed work* or *New work*, with the client's exact words beside the agreed text and an estimate of extra hours, cost and days. Approving a change saves a new agreement version.

8. **One review workspace, in tabs.** After *Analyse*, everything is on one page:
   - **Overview & readiness**: a build-readiness report (*Ready*, *Ready with outstanding decisions* or *Not ready*), calculated only from real decision states. It is never *Ready* while a critical decision is open, an answer conflicts, or a serious stress-test finding is unresolved. Each area shows its importance, evidence, what is open and the next action. The original request is kept exactly as pasted, and *Copy complete results* copies everything.
   - **Requirements**: each requirement has a stable ID (R-01…), the client's exact words, Confirmed / Unclear / Missing, two readings where the words allow them, filter and sort, your own notes, and requirements you add yourself (always labelled as yours, never as Confirmed).
   - **Brief Stress Test**: *Find what your brief fails to answer before your project begins.* Possible future disputes from three views (the client: *"That's not what I asked for"*; the developer: *"That was never included in the agreed scope"*; the project manager: *"Nobody defined what completion meant"*). Each finding has a severity with its reason, what the client may expect versus what the builder may assume, the gap, and an exact quote or a "missing information" label. Invented AI quotes are dropped, and a clear brief gets no findings. You can ask the client, mark resolved (with a note), edit, dismiss and reopen; unresolved, resolved and dismissed findings are shown separately.
   - **Agreement**: client vs builder. The client's words stay untouched on one side and your proposal is on the other. Each requirement moves through *Awaiting clarification → Builder review pending → Agreed*, or *Declined* / *Needs renegotiation*. A client clarification is never counted as your agreement, and Accept is blocked where the client's words are still unclear. Includes the full project history.
   - **Planning**: dependencies from fixed rules, labelled as suggestions. For example, online ordering needs a catalogue, cart, checkout, payment method and order notifications; each part shows whether the client mentioned it, and you mark it Needed, Not needed or Ask the client. Also shows which decisions are waiting on another one.
   - **Brief & questions**: client questions ranked Critical / High / Medium / Low, each with why it matters and what triggered it (edit, add, remove, mark answered, copy one or all); an editable brief (edit, add and remove sections, restore the generated version, copy, export .md or Word) where open points say *To be confirmed*; and a deliverables checklist (add, edit, delete, complete, reopen, reorder, filter, copy, export CSV). The checklist never assigns a responsible person you did not enter.

9. **Delivery and payments** (tracking only — no money moves through Alignify). Split the work into an optional advance and paid milestones, each linked to the agreed requirements. The payment plan travels with the agreement version, so the client confirms the scope and the payment plan together; if any amount changes afterwards, the page says it needs confirming again. Each milestone moves *Planned → In progress → Delivered → Approved* (or *Changes requested*): add delivery proof (a link and a note), send the client an **approval link**, and the client approves or asks for changes on their phone. Then mark it invoiced and record payments (part or full, with a reference). Unpaid invoices past the agreed terms show as **Overdue**. Approved scope changes can be priced and added as new milestones.
10. **Edit the final brief.** On the Brief page, **Edit brief** lets you change the title, add a summary, reword agreed answers and open questions, add your own sections (for example *Hosting and handover*) and change the sign-off text. An answer you reword is marked *Edited by you — confirm the new wording with the client*, so an edit never passes as the client's agreement. **Reset to generated** brings back the original. Edits are kept with the project and logged in its history.
11. **Documents and instructions on the plan.** Add a spec, style guide or your own build instructions to the Plan page: drop a file (.txt, .md, .csv or .docx, up to 2 MB) on the upload button, choose one, or type an instruction. The text is read in the browser, listed with the plan and included in the plan download, labelled as your material, not as agreed requirements. PDFs are not read yet; paste their text instead.
12. **Project record.** One page with the original request, requirements, every agreement version and who confirmed it, milestones with proof, approvals and payments, scope changes and the full history. Export as .md or print.

**Also:** contradiction warnings on the review (for example "simple" plus payments and login, a tiny budget for a big scope, or two different budgets), each showing the client's own words; a permanent **project history** (who did what, when, with before → after values); and **My projects** with Open / Closed / Archived, search, sorting, the project's stage (New request → Brief created → Clarification → Agreement → Active project → Completed) and backup download/import.

## ⚖️ How labels are decided

The AI never chooses a label. It only suggests quotes from the message and possible readings. Fixed rules in `lib/labels.ts` decide:

| Label | Rule |
|---|---|
| **Missing** | No exact words from the client's message cover this point |
| **Unclear** | It is mentioned, but it contains a vague word (soon, modern, flexible, maybe…), fits more than one answer, or gives no usable answer |
| **Confirmed** | It is mentioned, exactly one answer fits, and there is no vague word |

Every quote is checked against the original message (`lib/quotes.ts`), so the AI cannot invent what the client said. If Gemini is unavailable, rule-based backup logic (`lib/backup.ts`) reviews the message using the same labelling rules, and the page says why the AI was not used.

## 🏗️ Architecture and main technical decisions

```
Browser (Next.js pages, React)                     Server (Next.js API routes)          Google Gemini
──────────────────────────────                     ───────────────────────────          ─────────────
Paste / record ─────────────────────────────────▶  /api/analyze, /api/transcribe ────▶  model (JSON)
                                                      │  Zod validation of every reply
Rules decide labels (lib/labels.ts)  ◀──────────────  ┘  quotes checked against the message
Brief, checklist, questions, plan (lib/*)             (lib/backup.ts if AI unavailable)
localStorage (alignify.v1.*)  ── no database
Client links: data compressed into the URL #hash ──▶ /client, /agreement, /approve (client's phone)
Reply links  ◀──────────────────────────────────────  client sends back a link ─▶ /reply imports it
```

| Decision | Why |
|---|---|
| The AI suggests quotes; fixed rules choose the label | The problem statement says assumptions must never look like facts. Rules are testable; a model is not. |
| Every quote is matched against the original text | Stops the AI from inventing what the client said. |
| Zod schema on every AI reply, item by item | One bad item is dropped instead of breaking the whole review. |
| Rule-based backup when Gemini fails | The core workflow works with no API key and no network to Google. |
| No database, data in the browser | No accounts needed, nothing about the client stored on a server. Trade-off: data lives in one browser (backup file to move it). |
| Client data inside the link after `#` | Browsers never send the `#` part to the server, so the client flow needs no backend; links expire and can be revoked. |
| Payments are tracked only | Real payments would need a gateway, KYC and legal terms; tracking is honest about what is and isn't done. |

## 🔒 Privacy

- No database. Projects are saved only in the developer's browser. **Download backup** on My projects saves everything to a file you can import on any computer.
- Client links expire after 14 days and can be **revoked**: answers from a revoked or expired link are refused. A link that was already opened cannot be unsent, because nothing is stored on a server.
- Client pages only receive the questions or the agreed version you chose to share — never your locked answers or internal notes.
- The client link carries the questions inside the link itself, after the `#`. Browsers never send that part to the server.
- Voice: with the AI transcript on, each recording is sent once to our server and Google Gemini to be written down, and is never stored. With it off, only the browser's speech service hears the audio.
- The Gemini API key stays on the server.

## 🛠️ Tools & Technologies

| Area | Tools / Technologies |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, CSS |
| Design | An Awwwards-style landing page: opening counter, giant headline that rises out of a mask, a three.js pearl Möbius band (two sides, one surface, like an agreement) with light running along its single edge, a scroll-reactive marquee, a manifesto that lights up word by word, a pinned sideways story where each demo (review, ask, agree, track) is driven by the scroll, stacking step cards, magnetic buttons and a custom cursor. Reduced motion gets finished states and no pinning; without WebGL a drawn band is shown. Microinteractions across the app; an SVG “membrane” upload button on the Plan page; self-hosted fonts via Fontsource (Bricolage Grotesque, Instrument Serif, Instrument Sans, JetBrains Mono, Caveat) |
| Backend | Next.js API routes (`/api/analyze`, `/api/compare`, `/api/transcribe`, `/api/tidy`, `/api/scope`, `/api/disputes` (Brief Stress Test), `/api/ai-status`) |
| AI / LLM | Google Gemini API (`gemini-3.5-flash-lite`, with fallback models) |
| Validation | Zod schemas for every AI response |
| Voice | Gemini audio transcription (automatic English/Hindi/Hinglish detection) + Web Speech API for the live preview |
| Storage | Browser localStorage; client links encoded and compressed in the URL |
| Deployment | Vercel |
| Tests | Vitest (`npm test`) |
| Version Control | Git and GitHub |

## 🤖 AI Tools Disclosure

- **Manus** generated an early version of the frontend UI.
- **Google Gemini API** powers the message review and the comparison of answers inside the app.
- **Claude (Anthropic)** wrote a large share of the code with us, from our specifications and decisions: voice capture, Gemini setup, labelling rules, the client-link workflow, saved projects, the printable brief, the tabbed review workspace (readiness report, Brief Stress Test, agreement tracking, dependencies, editable brief and checklist), the landing page (3D Möbius hero, scroll-driven story and its animations), the plan documents upload and brief editing, delivery and payment tracking, the project record, and most of the automated tests. It also helped design the illustrations and logo concepts and draft this README.
- **ChatGPT** helped us brainstorm and refine our solution to the BriefReady problem statement.
- **NotebookLM** helped with research and documentation.

## 👩‍💻 Team Contributions

**Team Hogwarts_Hackers**

**Aditi Nayak**
- Frontend development
- UI/UX design
- Designing and improving the user experience

**Princi Srivastava** 
- Backend development
- Research
- Project documentation
- Supporting the technical architecture and project information

## ▶️ Run It Locally

You need **Node.js 20 or later**.

```bash
git clone https://github.com/aditianayak15-code/Alignify-Hogwarts_Hackers-.git
cd Alignify-Hogwarts_Hackers-
npm install
```

Create `.env.local` in the project folder:

```
GEMINI_API_KEY=your_key_here
```

```bash
npm run dev
```

Open **http://localhost:5300**. To check Gemini, open **http://localhost:5300/api/ai-status**.

## 🧪 Tests

```bash
npm test          # 66 automated tests: labels, quotes, links, voice, contradictions, scope check, stress test, readiness, commitments, dependencies, brief, checklist, backups, payment states and commitments, reading Word and text documents
npm run typecheck # TypeScript
npm run build     # production build
```

Browser end-to-end checks (Playwright, run during development) cover the full flow — paste → review → client link → agreement → milestones → client approval → payment → record — plus the landing page and phone layouts.

## ⚠️ Known limitations

- No accounts or login: projects live in one browser (use the backup file to move them).
- Reply links must be opened in the browser where the project is saved.
- A link already opened cannot be unsent; revoking only refuses its replies.
- Payments are tracked, not processed. Approvals and confirmations are recorded agreements, not legal e-signatures.
- AI quality depends on Gemini; without a key, the rule-based review is used.
- Plan documents: only .txt, .md, .csv and .docx are read (no PDFs or scanned images yet), and their text is stored in the browser.

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` with your Gemini key:

   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

3. Start the dev server:

   ```bash
   npm run dev
   ```

   The app runs at http://localhost:5306.

4. Typecheck and tests:

   ```bash
   npm run typecheck
   npm test
   ```

5. Production build:

   ```bash
   npm run build
   npm start
   ```

## Push to GitHub

```bash
git add -A
git commit -m "your message"
git push origin main
```

If the remote has new commits, pull first:

```bash
git pull origin main --rebaseush origin main
```ebuff.site
