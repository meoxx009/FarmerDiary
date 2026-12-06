# Supabase Database & Auth Setup Guide

Follow these manual steps in the Supabase Dashboard after creating your Supabase project and adding `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`.

## Step-by-Step Setup

1. **Run the initial migration SQL**
   - Open your Supabase Dashboard -> **SQL Editor** -> **New query**.
   - Copy and paste the full contents of `supabase/migrations/001_init.sql`.
   - Click **Run** and confirm it completes with no errors.

2. **Configure Auth URL settings**
   - Go to **Authentication** -> **URL Configuration**.
   - Set **Site URL** to:
     `http://localhost:3045`
   - Add to **Redirect URLs**:
     - `http://localhost:3045/**`
     - Later, add your Vercel production and preview URLs (for example `https://your-domain.vercel.app/**`).

3. **Review Email provider confirmation setting**
   - Go to **Authentication** -> **Providers** -> **Email**.
   - Decide on **Confirm email**:
     - Turn **off** for quick local/demo testing so new accounts sign in immediately.
     - Keep **on** if you want to verify email confirmation flows end-to-end.

4. **Confirm RLS is enabled on all 4 tables**
   - Go to **Database** -> **Tables** (`public` schema).
   - Confirm that **RLS enabled** is shown on all 4 tables:
     - `profiles`
     - `mandi_prices`
     - `warehouse_enquiries`
     - `ai_usage`

Once complete, reply **"SQL run ho gaya"** to run the Part 2 verification script.
