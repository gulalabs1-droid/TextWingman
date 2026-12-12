# Text Wingman Growth Foundations

Status: isolated feature branch, not a production release. Audit and work performed on December 12, 2026. The historical social counts supplied in the request were not independently refreshed and are not current results.

## Architecture Reviewed

- Next.js App Router, React, TypeScript and Tailwind; Vercel deployment.
- Supabase authentication, PostgreSQL, saved conversations, existing usage logs and migrations.
- Existing OpenAI reply generation, safety instructions, screenshot flow and guest use.
- Stripe checkout, subscription handling, webhooks and existing billing health checks; no live prices, products or entitlements changed.
- First-party analytics and Vercel Analytics, server-authorized `/admin/growth`, existing creative/lead tables and Court voting.
- Existing SEO guides, sitemap, social landing page and Remotion video factory. No new external publishing was performed.

## Implemented In This Branch

1. Privacy-conscious analytics: allowlisted event properties and attribution, origin-only referrers, redacted share paths, and removal of browser session replay. First-touch and latest campaign information stops being used after 90 days and is removed from browser storage on the next visit. Existing server event data is not deleted or subject to a new retention job.
2. More defensible measurement: conservative one-browser/one-account linkage for reporting only, ordered same-session funnel comparisons, and explicit unavailable billing values when Stripe is unavailable. These are observational associations, not proof of causation.
3. Growth dashboard: clearer estimates and per-1,000 units, 24-hour option, missing-session disclosure, and an aggregate creative CSV export. Existing server-side administrator authorization is preserved.
4. Acquisition: `/instagram`, `/youtube` and `/try` redirect to the existing guest-enabled social experience while preserving campaign parameters. These are aliases, not separate content-matched landing pages.
5. Mobile copy and instrumentation: clearer product promise and action, separate screenshot-selection and free-limit events, and typed-input events no longer mislabeled as paste events.
6. Reply safety: removed contradictory mind-reading instructions, strengthened explicit boundary handling and added 100 fictional evaluation inputs. The existing generator, response format and payment behavior remain in place.
7. Updated compatible transitive dependencies to address the npm-reported high and critical advisories. The latest production dependency audit still reports five moderate advisories in the Sentry build-tool dependency chain; review separately before release.

## Verification And Limits

- Automated tests: 146 passing, including attribution, reporting, safety and authorization-related regression tests. Lint and TypeScript checks pass.
- A production build succeeds using placeholder nonproduction credentials. No real payment, email, production database migration or live model call was made.
- Local browser checks: homepage at 320, 375, 390, 430, 768 and 1440 CSS pixels had no document-level horizontal overflow; the sample message and mobile menu worked; the Instagram alias preserved campaign parameters. This is not a substitute for iOS/Android keyboard, clipboard, screenshot-upload, assistive-technology or real in-app-browser testing.
- First touch begins when this version is first observed, not at a person's historical first visit. Existing dashboard source reporting is first observed within the selected window; full first-versus-last-touch reporting is not yet implemented.
- Browser/session IDs can be blocked, cleared or shared. Account linkage and creative-to-customer associations are approximations and are never used for authorization.
- Imported social snapshots may contain default zero values where the original metric was unknown; a nullable import schema and official integrations remain outstanding. Platform impressions are not invented here.
- Existing share links encode message content in their URL and the share-image feature intentionally exposes the shared text. Redacting analytics does not remove data already stored in logs, stop all server-side logging, or make a shared link private. Existing server-side error monitoring and historical analytics require a separate privacy review.
- No live Stripe reconciliation, checkout completion, real-signup flow, attribution verification against production, actual model-quality scoring, performance budget or verified customer lift was completed in this branch.
- Vercel lists the Supabase URL, service-role key, OpenAI key and Stripe key as applying to all environments. The preview may therefore use production services; do not submit real or test data there until isolated credentials and a separate test database are verified. No values were revealed or changed.
- Vercel reports the account is using single-factor authentication and labels several sensitive keys as regular configuration variables rather than secrets. The account owner should enable two-factor authentication and review secret storage and rotation with a tested rollout plan. This observation alone does not establish that keys were publicly exposed.

## Remaining Work, In Priority Order

1. Deploy to a protected preview with a separate test Supabase project and Stripe test keys. Confirm its environment cannot write to production. Test guest generation, screenshot upload, signup, checkout/webhook and event appearance end to end with synthetic data.
2. Resolve remaining audit findings after reviewing dependency upgrades. Define consent and retention policies with appropriate legal advice, review server logs/share-link design and establish deletion procedures for historical data.
3. Add a complete attribution and retention model: true first/last-touch reporting, experiment assignment, D1/D7/D30 cohorts, qualified visitors, payment/refund events and deduplication across server and browser events. Never use client identifiers for access control.
4. Audit and improve social metric imports so unknown values remain unavailable; connect official platform data only with authorized access. Add per-creative comparable-age reporting and measured customer outcomes.
5. Run a human-reviewed evaluation of the 100 fictional examples against the current generator, recording sendability, quality, diversity, latency and actual cost. The fixture is not itself a model evaluation.
6. Develop and test the requested Did I Fumble experience, case-specific Court URLs/OG cards, content-matched acquisition and SEO pages, creator tools, experiments and retention workflows. Existing Court cases and voting remain intact.
7. Produce and quality-check the requested new script inventory and rendered video previews, using real product footage and fictional scenarios. No new 30-script batch or six rendered previews were created in this work; no social posts were published.
8. Recruit real, consenting testers through relevant communities and measure the path from a tracked visit through a generated and copied reply. Avoid fake followers, fabricated outcomes and unsolicited bulk messages.

## Rollout And Rollback

Use the feature branch for review and a protected nonproduction preview first. No schema migration or new environment variable is required for the implemented changes. Verify the preview's actual environment configuration before sending any test input. Do not deploy to production until the connected-service, privacy and dependency checks above are complete. If a release is later made, roll back through the hosting provider to the previous verified deployment and separately verify billing and tracking; do not delete customer data.

## 30-Day Experiment Calendar

- Days 1-3: validate the isolated funnel, then recruit five consenting testers with anonymized examples. Record whether they generate, copy and return, plus why they chose or edited a reply.
- Days 4-7: recruit five more testers. Compare a concrete incoming-text hook with a real-product demonstration, using the same creative on each verified brand account. Keep the offer and landing page constant; do not fabricate results.
- Days 8-14: review the first cohort and produce two variations of the most promising hook. Fix observed friction before increasing volume. Compare each post at similar ages, while treating small samples as directional.
- Days 15-21: test one landing-page difference at a time only after event collection is reliable. Continue personal feedback sessions and compare actual copied replies, not just views.
- Days 22-30: review acquisition sources, repeat usage and verified billing. Keep, revise or stop each experiment using observed evidence; do not change pricing solely because sales are zero when checkout traffic is unknown.

At day 7, report tracked visits, starts, completed generations, copies and tester feedback. At day 14, add comparable-age platform views and returning sessions where available. At day 30, add verified checkout, paying-customer, retention and cost information when available. Missing information must be shown as unavailable, not zero. A shared profile link normally identifies a platform or campaign, not an individual video; use creative-specific links only where viewers can actually click them.

## Changed Areas

The feature branch modifies the homepage/composer, analytics and reply-learning API boundaries, analytics privacy utilities, funnel and Growth OS calculations/UI, reply prompt and safety checks, third-party telemetry settings, dependency lockfile and regression tests. It adds social alias routes, a fictional evaluation fixture and this rollout report. No migrations, feature flags or new environment variables were added. The exact changed-file list is available from the branch history.
