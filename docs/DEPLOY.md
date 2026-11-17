# Deploy the STREAM therapist portal

The repository publishes the Vite `dist/` folder to GitHub Pages through `.github/workflows/deploy.yml`. The production asset base is `/stream-frontend/`. The Vue router uses hash URLs such as `/stream-frontend/#/login`, which GitHub Pages can serve without route rewrites.

1. Open `nthn-gh/stream-frontend` on GitHub. In **Settings → Pages → Build and deployment**, choose **GitHub Actions** as the source.
2. In **Settings → Secrets and variables → Actions → Repository secrets**, create or update `VITE_SUPABASE_URL` with `https://bxunyqjcjpfarjcywmlx.supabase.co`. Create or update `VITE_SUPABASE_ANON_KEY` with the matching public anon key for the v2 project. The workflow reads these secrets when it builds the browser bundle.
3. Once the intended commits are on GitHub, open **Actions → Deploy to GitHub Pages → Run workflow**, select `main`, and run it. A push to `main` also starts the workflow automatically. Wait for both jobs to succeed, then copy the published URL from the deployment. The expected project URL is `https://nthn-gh.github.io/stream-frontend/`.
4. In the Supabase **v2** dashboard, open **Authentication → URL Configuration**. Set **Site URL** to the published portal base URL, including the trailing slash. Add that same exact URL under **Redirect URLs** and save.
5. Open the published URL and its `#/login` route to confirm that the portal loads. Sign in with an authorized v2 account when you are ready to verify authentication.

Run `npm run build` locally before publishing. It type-checks the portal and produces `dist/` using the values in the local `.env` when the variables are unset in the shell. CI uses the GitHub Actions secrets to rebuild the bundle.
