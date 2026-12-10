# Alignify — Settle It Before You Build It

Alignify is a platform that helps people get on the same page before starting a project. It brings clarity, shared understanding and better alignment to the early stages of building an idea.

Our goal is simple: make sure everyone is aligned before the building begins.

**Live demo:** [add the deployed link here]

## 🎯 Problem We Aim to Solve

When people work together, unclear expectations and different interpretations make it hard to move from an idea to execution. A client writes *"We need a modern website, ready soon, budget is flexible"*, and the developer has to guess what is being delivered, by when and for how much. Wrong guesses lead to rework, scope creep and disputes about money.

Alignify addresses this by finding what is clear, unclear or missing in the client's message, and settling it before development begins.

## 🧩 How It Works

1. **Capture the message.** The user types or pastes the client's message, or records the call in the browser and gets a live transcript (English India, English US or Hindi).
2. **Review 11 decisions.** Alignify checks the message for: what we deliver, scope and pages, deadline, budget, definition of done, content and copy, revisions, audience, look and feel, references, and tools and integrations.
3. **Label each one.**
   - **Confirmed:** one reading fits, and a real quote from the message backs it.
   - **Unclear:** the words allow more than one reading.
   - **Missing:** the message says nothing, so it becomes a question for the client.
4. **Compare with the client.** For unclear points, the developer locks the reading they mean, the client replies, and Alignify compares the two: Match, Partial, Conflict or No clear answer.
5. **Plan and quote.** Only confirmed points go into the agreed brief, build order, hours estimate and price. Open questions are ranked by how costly a wrong guess would be.

The AI (Google Gemini) only suggests readings and quotes. Fixed rules in code decide every label, and every quote is checked against the original message, so the AI cannot invent what the client said. If the AI is unavailable, rule-based backup logic reviews the message instead.

## 🛠️ Tools & Technologies

| Area | Tools / Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, CSS |
| UI/UX Design | Frontend UI generated with **Manus**, then edited by our team; [add any other design tools] |
| Backend | Next.js API routes (TypeScript on Node.js), Zod for validating AI responses |
| AI / LLM | Google Gemini API (`gemini-3.5-flash-lite`) |
| Voice input | Web Speech API (browser speech recognition) |
| Deployment | OpenNext for Cloudflare, Wrangler |
| Research & Documentation | [add tools used, including any AI assistants] |
| Version Control | Git and GitHub |

## 🤖 AI Tools Disclosure

- **Manus** generated the first version of the frontend UI. We then [describe what you changed, e.g. connected it to our API routes, changed the flow, fixed layout issues].
- **Google Gemini API** powers the message review and reply comparison inside the app.
- [List any other AI tools used to write code, research or documentation, and what they helped with.]

## 👩‍💻 Team Contributions

**Team Hogwarts_hackers**

**Aditi Nayak**
- [AI part she worked on, e.g. Gemini integration, prompts and response schemas]
- Frontend development
- UI/UX design
- Designing and improving the user experience

**Princi Srivastava** (team leader)
- Backend development
- Research
- Project documentation
- Supporting the technical architecture and project information

## ▶️ Run It Locally

You need **Node.js 20 or later** and **Git**.

```bash
git clone https://github.com/aditianayak15-code/Freelance.git
cd Freelance
npm install
```

Create a file called `.env.local` in the project folder:

```
GEMINI_API_KEY=your_key_here
```

Get a free key at [Google AI Studio](https://aistudio.google.com). Without a key, the app still runs using the backup rules.

> **Windows PowerShell:** use `Set-Content .env.local "GEMINI_API_KEY=your_key_here" -Encoding ascii`, because `echo ... > .env.local` saves the file in a format Next.js cannot read.

Then start the app:

```bash
npm run dev
```

Open **http://localhost:5300**.

---

**Alignify — Settle It Before You Build It.**
