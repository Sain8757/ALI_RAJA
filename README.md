# ALI RAJA | JMI Class 9 Entrance Preparation 2027

An AI-powered, offline-resilient Progressive Web Application (PWA) built for **Ali Raja** to prepare for the **Jamia Millia Islamia (JMI) Class 9 Entrance Examination 2027**, featuring:

- **MongoDB Atlas** persistence across 12 collections (`users`, `sessions`, `subjects`, `chapters`, `questions`, `aiContent`, `examAttempts`, `studentProgress`, `vocabulary`, `studyPlans`, `achievements`, `aiUsageLogs`)
- **Google Gemini AI** (`@google/genai`) Teacher, Question Generator, Mistake Remediation (10 fresh reassessment Qs), Vocabulary Builder, and Study Buddy
- **Argon2id Authentication** for two private accounts (`ali.raja` student & `parent` parent), HTTP-only Secure cookies, CSRF protection, and login rate limiting (public registration disabled)
- **Offline-Resilient PWA** (IndexedDB + Service Worker Cache API + idempotent cloud sync) optimized for iPad Safari, iPhone Safari, and Desktop

---

## 1. Master Reference Syllabus (10 Sections, 110 Learning Units)

Preserved verbatim from the **Meer Academic Press JMI and AMU Entrance Guide 2027–28** without merging Old NCERT and New NCERT:

1. Mathematics - Old NCERT (16 chapters)
2. Mathematics - Ganita Prakash New NCERT (14 chapters)
3. Science - Old NCERT (13 chapters)
4. Science - Curiosity New NCERT (13 chapters)
5. English Grammar (15 topics)
6. History - Our Pasts III (8 chapters)
7. Geography - Resources and Development (6 chapters)
8. Civics - Social and Political Life III (8 chapters)
9. Exploring Society New NCERT (7 chapters)
10. Supplementary Notes - English (6 topics) & Science (4 topics)

Every chapter contains **5 independently tracked sections**:
1. **AI Notes** (Short, Detailed, Bullet points, Easy Hindi, Definitions, Concepts, Solved Examples, Formulas, Exam-oriented points, Last-minute revision, Offline download, tappable glossary words)
2. **Daily MCQ Examination** (100 Qs / 120 Min — 40 Easy, 40 Moderate, 20 Hard, 72s avg benchmark without per-question lock)
3. **Chapter Test** (Adaptive 25 / 50 / 100-question tests)
4. **Revision & Mistake Notebook** (AI explanation + 10 fresh reassessment Qs)
5. **Vocabulary Builder** (English meaning, Hindi meaning, Easy Hindi definition, Pronunciation, Example, Save/Favourite, Daily Vocab Test)

---

## 2. Environment Variables (Vercel)

Configure these in **Vercel Project Settings -> Environment Variables** (see `.env.example`):

- `MONGODB_URI` — MongoDB Atlas connection string
- `MONGODB_DB` — Database name (e.g. `ali_raja_jmi_2027`)
- `GEMINI_API_KEY` — Google Gemini API key (server-side only)
- `GEMINI_MODEL` — Supported Gemini model ID (e.g. `gemini-2.5-flash`)
- `SESSION_SECRET` — Long random secret (`openssl rand -hex 32`)
- *(Optional)* `BOOTSTRAP_TOKEN` — One-time secret protecting initial account setup

Never commit `.env` or real passwords to GitHub.

---

## 3. Deployment & One-Time Account Bootstrap

1. **Install dependencies & verify locally**:
   ```bash
   npm install
   npm test
   ```
2. **Deploy to Vercel** (Preview branch first, then Production after testing):
   - Push your development branch to GitHub (`git push -u origin <branch>`), verify the Vercel Preview URL.
   - Ensure the 5 environment variables above are configured in Vercel.
3. **Bootstrap Initial Accounts (`ali.raja` & `parent`)**:
   - **Option A (CLI)**: Set env vars locally in `.env.local` and run:
     ```bash
     npm run bootstrap
     ```
   - **Option B (Browser One-Time Setup)**: Open the deployed app when `users` is empty — the Initial Account Setup screen lets you set strong passwords for `ali.raja` and `parent` once, seeds the 10 sections / 110 chapters / 432 curated MCQs safely, and permanently locks bootstrap.
4. **Run Safe Migrations** (anytime syllabus/indexes need verification without overwriting student data):
   ```bash
   npm run migrate
   ```

---

## 4. iPad & iPhone Safari PWA Installation

1. Open `https://aliraja.vercel.app` in **Safari**.
2. Sign in as `ali.raja` while online so the syllabus, question bank, and initial notes cache locally.
3. Tap **Share** -> **Add to Home Screen** -> **Add**.
4. Launch **ALI RAJA** from the Home Screen for standalone operation online and offline.
