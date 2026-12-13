# Alignify

A bright, ivory-and-orange frontend for Alignify. Great work starts with alignment.

Live site (anyone with the link): https://alignify-dvhdbu.freebuff.site
Preview: https://alignify-dvhdbu-preview.freebuff.site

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
git pull origin main --rebase
git push origin main
```

## Live site

https://alignify-dvhdbu.freebuff.site
