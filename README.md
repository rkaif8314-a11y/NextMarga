# NextMarga

### Discover opportunities. Build your path. Move forward.

NextMarga is a student-focused opportunity discovery and career guidance platform. It helps learners find scholarships, competitions, examinations, internships, research opportunities, hackathons, jobs and career pathways, then turn those discoveries into practical next steps.

## Product areas

- **Opportunity discovery:** browse and filter opportunities, check deadlines and follow official application links.
- **Student profile:** manage education stage, location, interests, skills and goals.
- **Career roadmaps:** break longer-term goals into manageable milestones.
- **Applications and dossier:** track applications, tasks, documents and progress.
- **Marga / CareerAI:** receive structured guidance for career exploration, preparation and planning.

Public opportunity discovery and account-based features are separate concerns: browsing and official application links can be available without an account, while personal records and protected AI endpoints require authentication.

## Technology

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Authentication | Firebase Authentication (Identity Toolkit REST API adapter) |
| Database | Cloud Firestore (REST adapter) |
| Server-side identity verification | Firebase Identity Toolkit token lookup |
| Server-side privileged Firestore access | Firebase service account |
| Profile images | Firebase Storage |
| AI integrations | Existing Gemini and OpenAI API integrations; provider abstraction/free-first routing is a planned hardening task |
| Deployment | Vercel |
| Mobile wrapper | Capacitor |

**Firebase is the source of truth for authentication and application data.** Supabase is not the selected backend for this project. Do not reintroduce Supabase Auth, Supabase database calls or Supabase environment variables.

## Architecture overview

```text
React + TypeScript + Vite
        |
        +-- Public opportunity discovery
        +-- Authenticated profile / applications / roadmaps
        +-- Authenticated AI requests
                    |
                    v
              Server API boundary
                    |
          +---------+----------+
          |                    |
     Firebase token       AI provider APIs
       verification       (existing integrations)
          |
          v
      Firestore
          |
      Firebase Storage
      (profile images)
```

The browser uses Firebase web configuration only. Firebase service-account credentials and AI provider keys must remain server-side and must never use a `VITE_` prefix.

## Repository layout

```text
NextMarga/
├── api/                    # Server-side API handlers
├── public/                 # Static assets and PWA files
├── src/
│   ├── components/         # UI components and screens
│   ├── data/               # Product data
│   ├── lib/                # Firebase adapter and application services
│   └── types/              # Shared TypeScript types
├── firestore.rules         # Firestore security rules
├── firestore.indexes.json  # Firestore indexes
├── storage.rules           # Firebase Storage security rules
├── firebase.json           # Firebase CLI configuration
├── server.ts               # Express/Vite development server and API routes
├── package.json
└── README.md
```

## Run locally

### 1. Clone and install

```bash
git clone https://github.com/rkaif8314-a11y/NextMarga.git
cd NextMarga
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in the values from the Firebase project and the relevant server-side AI provider accounts.

| Variable | Where used | Purpose |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | Browser | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Browser | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Browser | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Browser | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Browser | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Browser | Firebase app ID |
| `VITE_GOOGLE_CLIENT_ID` | Browser | Google OAuth client ID, only if Google sign-in is enabled |
| `FIREBASE_API_KEY` | Server | Firebase Identity Toolkit API key |
| `FIREBASE_PROJECT_ID` | Server | Firebase project ID |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Server | Service-account JSON used for privileged Firestore operations |
| `OPENAI_API_KEY` | Server | Existing OpenAI integration credential |
| `OPENAI_MODEL` | Server | Optional OpenAI model override |
| `GEMINI_API_KEY` | Server | Existing Gemini integration credential |
| `GEMINI_MODEL` | Server | Optional Gemini model override |
| `APP_URL` | Server/config | Canonical application URL |

Values beginning with `VITE_` are bundled into the browser. **Never put service-account JSON, private keys or AI provider secrets in a `VITE_` variable.** Never commit `.env.local` or real credentials.

### 3. Start development

```bash
npm run dev
```

### 4. Validate

```bash
npm run lint
npm run build
```

The project also exposes `npm run typecheck` as a TypeScript check.

## Firebase configuration and security

Firebase Authentication and Cloud Firestore are the selected identity and data services. Security rules are maintained in `firestore.rules` and `storage.rules`; indexes are maintained in `firestore.indexes.json`.

After reviewing and testing rules against the intended production project, deploy them deliberately from the repository root:

```bash
npx firebase-tools use nextmarga-c6a39
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
```

Do not run a production rules deployment merely because a local file changed. First validate the rules, confirm the target Firebase project, and review the deployment diff.

## AI and student privacy

The current repository contains existing Gemini and OpenAI integrations. A unified provider gateway, free-tier-first routing, quotas, caching, monitoring and explicit paid-provider opt-in are planned work; this README does not claim those controls are already implemented.

Do not send student names, contact details, precise location, private application records or other personal data to an AI provider unless the data flow, provider terms, consent and retention controls have been reviewed. Keep AI credentials server-side. Protected AI endpoints must verify Firebase ID tokens and enforce server-side rate limits.

## Product principles

- Student access to core discovery and guidance must remain free.
- Prefer official opportunity sources and direct official application links.
- Never invent deadlines, eligibility requirements, fees or application links.
- Show uncertainty when source evidence is incomplete.
- Do not sell student personal data or use paid ranking manipulation.
- Follow source terms, robots policies and applicable privacy requirements.

## Production

- **Application:** https://next-marga.vercel.app/
- **Repository:** https://github.com/rkaif8314-a11y/NextMarga

Production environment variables are managed in the deployment platform. Do not copy secrets into issues, pull requests, chat messages or source files.

## Before opening a pull request

1. Run `npm run lint`.
2. Run `npm run build`.
3. Test the changed authentication and authorization paths.
4. Verify Firestore and Storage rules with the Firebase Emulator Suite where applicable.
5. Confirm no secret or private user data is included in the diff.
6. Describe any required environment-variable or Firebase configuration changes.

## Project vision

NextMarga aims to help students move from **“What opportunities are available to me?”** to **“Which ones fit, why do they fit, and what should I do next?”**

**NextMarga — Find your opportunity. Build your roadmap. Shape your future.**
