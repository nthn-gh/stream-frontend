# Live therapist portal tests

Run these commands from the `stream-frontend` directory. The live suite is separate from `npm run test:e2e`.

1. Start the portal with `npm run dev -- --port 5173 --strictPort` and leave it open. Verify locally that `VITE_SUPABASE_URL` points to project `bxunyqjcjpfarjcywmlx`. Keep the environment contents private.
2. In a second terminal, run `npm run live:login`. Sign in as the admin in the headed browser. Once the Administration page appears, press **Resume** in the Playwright Inspector. In the new browser context, sign in as **Dr. Demo Therapist**, wait for the Dashboard, then press **Resume** again. The setup saves each authenticated browser session under `e2e-live/.auth/`. Keep those files private and use the same `localhost` origin for both commands.
3. Run `npm run test:live` when you are ready to exercise the demo records. You can list the scenarios without opening a browser with `npx playwright test -c playwright.live.config.ts --list`.

The suite checks the admin overview, assigns **Test Patient** to **Dr. Demo Therapist** if needed, temporarily deactivates the therapist with the reason `Playwright live test`, and reactivates the account. If a failure interrupts the cycle after deactivation is attempted, teardown checks the admin UI and reactivates the therapist if still deactivated. Teardown requires the portal and admin session to remain available.

The suite creates **Live test plan** for **Test Patient** with Elbow Extension, Shoulder Flexion, and Knee Extension. The portal requires a linked patient app account and attempts to notify the patient when the plan is saved. The Android app creates sessions when the patient starts an exercise. If a plan with the exact name already exists, the suite checks its exercises and leaves the existing plan in place. An incomplete plan fails this check without creating a duplicate.

A passing run leaves the therapist verified and active, Test Patient assigned to that therapist, the plan in place, and the audit entries available. Repeat runs may add deactivation and reactivation audit entries. The audit check requires a matching assignment audit entry even if assignment was skipped. The suite changes neither the **Test Therapist** account nor any other patient's assignment.

Playwright writes its JSON results to `test-results-live/results.json`. Each executed test attaches the observed Supabase method, path and status. Traces, screenshots and videos are disabled in both projects because Playwright diagnostics can capture credentials and session data. The login state and live results directories are ignored by Git.
