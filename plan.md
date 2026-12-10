# Alignify — Implementation Plan

## Product approach
Build a single responsive React + TypeScript application for the complete Alignify clarification flow: Paste → Review → Ask → Compare → Brief. One persistent client-side project state will preserve the source request, selected sample, requirement statuses, locked private developer response, client reply, comparison/agreement result, editable brief, checklist completion, language, and current step in localStorage. The UI will call the project's Express API using validated JSON contracts for requirement analysis, question generation, expectation comparison, and brief generation. The server will call Gemini only when a protected `GEMINI_API_KEY` exists; otherwise it returns an explicit unavailable result. The frontend will use a clearly labeled deterministic manual fallback and will never imply that unavailable AI ran.

## Design
- **Design movement:** Premium SaaS editorial minimalism, shaped by quiet architectural geometry and paper-based agreement documents.
- **Core principles:** Calm confidence; distinct but fair party perspectives; explicit agreement states; minimal content with high scanability.
- **Color philosophy:** The warm cream paper palette makes decisions feel considered and readable. Indigo identifies the developer, terracotta the client, green confirmed facts, amber uncertainty, and soft red missing decisions. Navy/indigo is reserved for selective depth.
- **Layout paradigm:** Spacious split hero on the landing screen; a compact, persistent stepper and one focused paper-like work surface per workflow step. Single-column stacking on mobile.
- **Signature elements:** A geometric convergence mark in the logo; paired indigo/terracotta perspective rails; a tilted result stamp for the independent comparison.
- **Interaction philosophy:** One primary action per stage, backward navigation without data loss, instant language switching, direct sample loading, and copy-ready outputs.
- **Animation:** Short, low-amplitude entrance and hover transitions; subtle hero float; no blocking transitions or motion required to understand state.
- **Typography system:** Inter with robust system fallbacks and Noto Sans Devanagari/Noto Sans Kannada for Indic scripts; hierarchy uses confident compact headings, clear body text, and quiet labels.
- **Brand essence:** A project agreement workspace for clients and developers that resolves mismatched interpretations before implementation; **clear, fair, composed**.
- **Brand voice:** Direct, constructive, and specific. Examples: “Your project deserves clarity before code.” “Keep the open decisions visible until both sides agree.”
- **Wordmark & logo:** Small custom interlocking path/compass-star mark followed by an uppercase ALIGNIFY wordmark; favicon uses the standalone mark.
- **Signature brand color:** Indigo `#3D4DB7`, balanced by the warm cream foundation and terracotta counterpoint.

## Application structure
- `index.html`: document shell, title, favicon, font fallbacks.
- `src/main.tsx`: React entry point.
- `src/App.tsx`: application shell, reusable workflow screens, localized state and transitions.
- `src/styles.css`: responsive visual system and component styling.
- `src/i18n.ts`: English, Hindi, and Kannada UI message catalogs.
- `src/types.ts`: requirement, comparison, brief, and persistent-state types.
- `src/analysis.ts`: explicitly manual, offline fallback heuristics and sample-project examples.
- `server/index.ts`: Express API routes, Gemini server-only client call, JSON validation, and safe errors.
- `public/manus-routes.json`: declared source route `/` for Preview routing.
- `public/alignify-hero.png`, `public/favicon.svg`: original hero illustration and geometric brand mark.

## Dependencies and serving
Use Vite + React + TypeScript with Express and a single `tsx` development process that serves the Vite frontend and `/api/*` handlers on port 3000. Use lucide-react icons and Framer Motion for restrained transitions. Pin the package manager and add reviewed lifecycle policy before installing Node dependencies. Configure TypeScript diagnostics before the first application source edit. Browser localStorage is the only persistence store; no database is required. `GEMINI_API_KEY` is a protected server environment value, never bundled to the browser. When unset, API routes return a structured service-unavailable contract and the application offers its deterministic manual review mode.