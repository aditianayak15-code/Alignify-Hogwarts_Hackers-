# Alignify — Settle It Before You Build It

Alignify helps freelancers, agencies and their clients agree on a project **before** any work starts. It finds what is clear, unclear or missing in a client's request, lets both sides answer the open points independently, and turns what they agree into a signed project brief.


## 🎯 Problem We Aim to Solve

Clients rarely send a complete brief. A message like *"We need a modern website, ready soon, budget is flexible"* hides the decisions that matter most: what is delivered, how many pages, the real deadline, the real budget. The developer guesses, the guess is wrong, and the project ends in rework, scope creep and arguments about money.

## 🧩 How It Works

Alignify guides you through five steps, shown at the top of every page.

1. **Add the message.** Paste the client's message, or record the call. Voice works in Chrome and Edge in English and 10 Indian languages.
2. **Review.** Alignify checks 11 decisions (deliverable, scope and pages, deadline, budget, definition of done, content, revisions, audience, look and feel, references, tools and integrations) and labels each one **Confirmed**, **Unclear** or **Missing**, with a one-line reason.
3. **Ask the client.**
   - The developer locks their own answer for each open point. This stays private.
   - The developer sends the client **one link** (WhatsApp, email or copy).
   - The client answers on their phone. They can pick an option, write their own answer, or say "Not decided yet". They never see the developer's answers, so neither side influences the other.
   - The client confirms their answers and sends back a reply link. Alignify compares both sides automatically: **Match**, **Partial**, **Conflict** or **No clear answer**.
4. **Sign off.** A point only counts as agreed when **both sides** have committed: the client confirmed their answer, and the developer clicks **Confirm agreement** or **Accept client's answer**.
5. **Plan, quote and final brief.** Agreed points become a build plan, an hours estimate and a printable brief (**Print / Save as PDF**) with signature lines. Open points stay listed as "Still to confirm" and are kept out of the price.

Every project is saved in the browser and listed under **My projects**.

## ⚖️ How labels are decided

The AI never chooses a label. It only suggests quotes from the message and possible readings. Fixed rules in `lib/labels.ts` decide:

| Label | Rule |
|---|---|
| **Missing** | No exact words from the client's message cover this point |
| **Unclear** | It is mentioned, but it contains a vague word (soon, modern, flexible, maybe…), fits more than one answer, or gives no usable answer |
| **Confirmed** | It is mentioned, exactly one answer fits, and there is no vague word |

Every quote is checked against the original message (`lib/quotes.ts`), so the AI cannot invent what the client said. If Gemini is unavailable, rule-based backup logic (`lib/backup.ts`) reviews the message using the same labelling rules, and the page says why the AI was not used.

## 🔒 Privacy

- No database. Projects are saved only in the developer's browser.
- The client link carries the questions inside the link itself, after the `#`. Browsers never send that part to the server.
- Voice is turned into text by the browser's speech service. Our server never receives audio.
- The Gemini API key stays on the server.

## 🛠️ Tools & Technologies

| Area | Tools / Technologies |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, CSS |
| Backend | Next.js API routes (`/api/analyze`, `/api/compare`, `/api/ai-status`) |
| AI / LLM | Google Gemini API (`gemini-3.5-flash-lite`, with fallback models) |
| Validation | Zod schemas for every AI response |
| Voice | Web Speech API |
| Storage | Browser localStorage; client links encoded and compressed in the URL |
| Deployment | Vercel |
| Version Control | Git and GitHub |

## 🤖 AI Tools Disclosure

- **Manus** generated an early version of the frontend UI.
- **Google Gemini API** powers the message review and the comparison of answers inside the app.
- **Claude (Anthropic)** helped write and debug code (voice capture, Gemini setup, labelling rules, the client-link workflow, saved projects and the printable brief), design the illustrations and logo concepts, and draft this README.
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

