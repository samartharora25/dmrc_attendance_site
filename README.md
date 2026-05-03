# DMRC Attendance Web (basic)

Matches the screenshots style: landing page, navbar login (mail id + employee code + station + password + captcha), then camera capture and attendance marking.

## Setup

1. Copy env file:

```bash
cd "C:\Users\Samarth\OneDrive\Desktop\dmrc attendance app\dmrc-attendance"
copy .env.example .env
```

2. Fill `.env`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

3. Install + run:

```bash
npm install
npm run dev
```

## Supabase assumptions

This UI expects:

- **Auth** enabled (email/password). Login uses `signInWithPassword`.
- Table **`employees`** with columns:
  - `id` (uuid or int)
  - `name` (text)
  - `email` (text, unique)
  - `employee_code` (text)
  - `station` (text)
- Table **`attendance`** with columns:
  - `id`
  - `employee_id`
  - `name`
  - `email`
  - `employee_code`
  - `station`
  - `entry_time` (timestamptz)
  - `capture_url` (text, nullable)
- Storage bucket **`captures`** (optional). If it isn't configured, attendance will still insert, but `capture_url` may be null.

