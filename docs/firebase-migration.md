# Firebase migration

This branch moves NextMarga's browser data/auth calls and the AI API authentication from Supabase to Firebase Authentication and Cloud Firestore. The client uses Firebase's supported Identity Toolkit and Firestore REST APIs; the server verifies Firebase ID tokens and accesses Firestore with the service account. No service-account credentials belong in Git.

## Firebase project

- Project ID: `nextmarga-c6a39`
- Firestore database ID: `(default)`
- Enable Email/Password and Email Link in Firebase Authentication.
- Enable Google as a provider if Google sign-in is needed.
- Add `next-marga.vercel.app` and `localhost` to Firebase Authentication's authorised domains.

## Environment variables

Set these for Production, Preview and Development in Vercel as applicable:

| Name | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase Web API key (public client config) |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Web auth domain |
| `VITE_FIREBASE_PROJECT_ID` | `nextmarga-c6a39` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase web config value |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase web config value |
| `VITE_FIREBASE_APP_ID` | Firebase web config value |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth Web client ID; required for the Google button |
| `FIREBASE_API_KEY` | Server-side Firebase Web API key used to validate ID tokens |
| `FIREBASE_PROJECT_ID` | `nextmarga-c6a39` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Complete Firebase service-account JSON; server-only secret |
| `OPENAI_API_KEY` | Server-side key for Marga and assessment endpoints |
| `OPENAI_MODEL` | Optional model override |
| `GEMINI_API_KEY` | Used by the local Express development server |

The service-account JSON is highly sensitive. Never use a `VITE_` prefix for it, commit it, or paste it into source files. Rotate any private key that has been exposed outside Vercel's secret store.

## Firestore collections

The current app data layer expects these top-level collections:

- `profiles/{uid}`: private student profile.
- `opportunities/{opportunityId}`: verified public opportunity records.
- `applications/{uid}__{opportunityId}`: a student's saved/tracked opportunity.
- `notifications/{notificationId}`: private user notifications.
- `roadmap_phases/{phaseId}`: private roadmap phases.
- `roadmap_goals/{goalId}`: goals linked by `phase_id` to a roadmap phase.

The Firestore rules restrict student documents to their owning Firebase UID. Opportunity reads are public only when `is_verified == true`; client writes are denied. Server-side opportunity administration should use a trusted service account or a server-controlled admin custom claim.

## Deploy Firestore rules and indexes

From the repository root:

```bash
npx firebase-tools login
npx firebase-tools use nextmarga-c6a39
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

The rules and composite indexes are in `firestore.rules` and `firestore.indexes.json`.

## Important data migration note

Deploying Firestore rules does not copy the old Supabase database. The repository contains legacy SQL seed files, but it does not contain a verified export of the live Supabase database. Do not blindly import the sample opportunity seed: some sample deadlines are already past and must be rechecked. Before switching production users, import reviewed opportunity records into `opportunities` and decide whether existing profiles, applications, notifications and roadmaps need migration from Supabase.

## Authentication notes

Email/password sign-in uses Firebase Authentication. The email OTP option sends a Firebase email sign-in link. Google sign-in uses Google Identity Services and requires `VITE_GOOGLE_CLIENT_ID` to be set for the deployed app. The Google OAuth client must allow the production domain as an authorised JavaScript origin.

## Deploy application

After merging this branch, ensure the Vercel environment variables are saved and redeploy the project. The source does not deploy automatically from this branch until it is merged or separately connected to a Vercel preview.
