# Kirabo's Reading Corner

A private, responsive reading sanctuary made as a birthday gift for Kirabo Patience Evans.

## Included

- React + Vite responsive web application
- Installable PWA shell for phone and laptop
- Supabase email/password authentication
- Database-level allowlist + row-level security
- Romance-focused novel discovery via Gutendex (Project Gutenberg catalogue)
- Open Library metadata search
- Reading screen for eligible public-domain text editions
- Personal journal, saved quotes, bookmarks and reading progress
- Annual reading goal
- Birthday surprise page
- Local demo mode when Supabase credentials are not configured

## 1. Requirements

- Node.js 20 or newer
- npm
- A Supabase project (free tier is sufficient to start)

## 2. Install

```bash
npm install
```

## 3. Configure Supabase

1. Create a project at https://supabase.com.
2. Open `supabase/schema.sql`.
3. Replace `REPLACE-WITH-KIRABO-EMAIL@example.com` with Kirabo's exact email address.
4. Run the complete SQL in Supabase Dashboard > SQL Editor.
5. In Authentication > Providers, enable Email.
6. Create Kirabo's user in Authentication > Users (or allow her to sign up after the allowlist is in place).
7. Disable public signups after her account is created, if you want the strictest private setup.
8. Copy the Project URL and anon/public key from Project Settings > API.

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Only the anon/public key belongs in the frontend. NEVER use the service-role key in this project.

**Private access:** The database checks the signed-in user's email against the allowlist in the private schema. The app also checks the allowlist before opening the library. Anyone else is denied access to personal records by RLS.

## 4. Run locally

```bash
npm run dev
```

Open the local URL shown by Vite.

If Supabase variables are absent, the app opens in local demo mode. Demo notes are stored in that browser only and are not synced. Configure Supabase for Kirabo's private account and cross-device sync.

## 5. Deploy to Vercel

1. Push this folder to a private GitHub repository.
2. Import the repository into Vercel.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Project Settings > Environment Variables.
4. Deploy.
5. In Supabase Authentication > URL Configuration, add your Vercel URL to Site URL and Redirect URLs.

## 6. Install on a phone

Once deployed, open the website in Chrome on Android, use the browser menu, and choose **Install app** or **Add to Home screen**. The PWA manifest and service worker are included.

For a store-distributed native Android/iOS package, Capacitor can be added after the web version is tested. iOS builds require macOS and Xcode.

## 7. Content and copyright notes

- Gutendex indexes Project Gutenberg books. Availability and format vary by title and territory.
- The reader only offers a direct in-app text reader for titles that expose a plain-text edition.
- Open Library is used for discovery/metadata, not as a source of unrestricted full-text novels.
- Do not upload modern copyrighted novels unless the rights holder has granted permission.
- Project Gutenberg terms and trademark rules can vary by country; check the book's rights notice before redistributing or hosting it.

## 8. Personalize the birthday surprise

In `src/App.jsx`, find `BIRTHDAY_LETTER` and edit the message to make it sound like you. The current copy is a warm placeholder and can be personalized before gifting.

## 9. Important production checklist

- Use a strong unique password for Kirabo's account.
- Verify her email address.
- Keep the Supabase project private and never share service-role credentials.
- Test login, logout, bookmarks, notes and reading progress on both phone and laptop.
- Set Supabase Auth redirect URLs correctly.
- Review the chosen books' rights notices before sharing the app.
