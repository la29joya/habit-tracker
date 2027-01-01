# RESET – cara online-kan (tanpa install apa pun, cocok untuk Windows 7)
1. supabase.com > New project > SQL Editor > tempel isi `supabase.sql` > Run.
2. github.com > New repository (Private) > "uploading an existing file" > seret SEMUA isi folder ini (termasuk folder app, lib, public) > Commit.
3. vercel.com > Add New Project > pilih repo. Isi Environment Variables (dari Supabase > Project Settings > API):
   - NEXT_PUBLIC_SUPABASE_URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY (anon/publishable key, JANGAN service_role)
4. Deploy. Lalu di Supabase > Authentication > URL Configuration, isi Site URL dengan alamat Vercel.
5. Di HP: Android Chrome > menu > Install app. iPhone Safari > Share > Add to Home Screen.
