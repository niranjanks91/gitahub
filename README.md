# GitaHub

**Post your work status as a commit. Get a Bhagavad Gita verse back.**

GitaHub is a GitHub-style social network for people at work: engineers, PMs, designers, founders and everyone in between. You write what happened today the way you'd text a friend. GitaHub tidies your grammar, acknowledges how you feel, and finds a verse from the Bhagavad Gita that fits. Flip to **Roast mode** and the Gita roasts you instead.

Live: **https://gitahub-lime.vercel.app**

## Features

- **Commits:** post a status, get a grammar fix, an acknowledgment and a matching verse (Calm) or a roast (Roast).
- **Sea of commits:** top commits, top roasts and most-related posts, plus a GitHub-issues-style search.
- **Relate, comment, roast and fork** other people's commits.
- **Ask, Arjuna:** open a work dilemma and get answers backed by verses, with Helpful votes.
- **The Lotus:** one currency. Earn lotuses by posting, commenting and answering. Give 1 to relate, get 2 back.
- **Profiles:** dharma statement, stats and your commits.
- **Calm and Roast modes**, each with its own generated soundtrack (Web Audio, no files).
- Sign in with Google, GitHub or an email link. Anonymous posts disappear after 30 minutes.

## How it's built

| Part | What it uses |
|---|---|
| `public/index.html` | The whole app: one self-contained HTML file, vanilla JavaScript, no build step |
| `public/privacy/` | Privacy page with a data-deletion request form |
| `api/gita.json` | All 701 verses: transliteration and word meanings, from the gita/gita dataset |
| `api/ai.js` | Vercel function that finds verses and writes roasts. Tries Groq (OpenAI's open `gpt-oss-120b`), then Gemini, then Vercel AI Gateway |
| `supabase/migrations/` | Database schema: tables, row-level security, and triggers that keep the lotus economy server-side |
| `supabase/seed.sql` | Starter posts and dilemmas |

Verse references and meanings are grounded in the open [gita/gita](https://github.com/gita/gita) dataset (public domain): the AI picks verses, then rewrites each one from its actual Sanskrit and word meanings, stored in `api/gita.json`.

If AI is unavailable, the app falls back to built-in keyword matching over a curated set of verses, so it never breaks.

## Run your own copy

1. **Database.** Create a free [Supabase](https://supabase.com) project. Run the files in `supabase/migrations/` in order, then `supabase/seed.sql`, in the SQL editor.
2. **Point the app at it.** In `public/index.html`, replace `SB_URL` and `SB_KEY` near the top of the script with your project URL and publishable key.
3. **Sign-in.** In Supabase → Authentication, set your site URL and add Google or GitHub as providers.
4. **Deploy.** Import this repo into [Vercel](https://vercel.com). It serves `public/` and turns `api/ai.js` into a function.
5. **AI.** Add a free `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) in Vercel → Settings → Environment Variables.

To try it without any setup, open `public/index.html` in a browser. It runs in demo mode with sample data.

## Contributing

Ideas, verse corrections and pull requests are welcome. Good first contributions:

- **Verse accuracy:** check translations and roasted retellings in the `V` list inside `public/index.html`.
- **A verified verse library:** all 700 verses, so AI only picks a number and the wording always comes from a checked source.
- **Accessibility and mobile polish.**

Please keep roasts about situations, never about people.

## License

[MIT](LICENSE)
