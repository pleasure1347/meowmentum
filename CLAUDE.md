# Meowmentum

Personal habit tracker (desktop + iPhone PWA) that doubles as a portfolio piece. The owner is the only user.

## Read first

- `HANDOFF.md` (gitignored, local only): where the last session stopped, pitfalls, prioritized TODO. Read it at the start of every session. After finishing each small piece of work (a fix, a feature, a verification pass), update it so a fresh session can resume from it alone.

- `SPEC.md`: the single source of truth for every product decision and the phase plan. Read the relevant section before building a feature. When the spec is silent or ambiguous, ask the user, then record the answer in `SPEC.md`.
- `design-inspo/`: the user's visual references (images + `notes.md`). Before any UI or visual change, look through it and match its taste. Reference only: its files never ship.

## Working with the user

- Talk in Simplified Chinese; code, identifiers and commit messages stay in English.
- Work phase by phase (`SPEC.md` §14). A phase is done when its features work end to end and `npm test` and `npm run build` both pass. Then report, tick the phase under 进度 in `SPEC.md`, and wait for the user's go-ahead before starting the next phase.

## Privacy (public repo)

Personal data lives only on the user's devices and in their Supabase project. Before every commit, read the staged diff and confirm it holds only code, original assets, and licensed fonts/audio with attribution. Check specifically for: real habit names or other personal data, any email other than the GitHub noreply address, `.env*` contents, the Supabase `service_role` key, files from `design-inspo/`, backup/export JSON. Demo and seed data use generic habits (water, reading, exercise).

## Code conventions

- Dates are local calendar dates stored as `YYYY-MM-DD` strings; all date math goes through `src/lib/dates.ts`. Day boundary is local midnight; weeks start Monday.
- Sync-ready records: client-generated ids (UUID, or deterministic like `${habitId}:${date}` for one-per-day rows), `createdAt`/`updatedAt` in epoch ms, soft delete via `deletedAt`. Derived values (streaks, rates, balances) are computed, never stored.
- Business rules live as pure functions in `src/domain/`, covered by Vitest; UI and DB code call them. Any change to date, streak, backfill, sleep-night or economy logic ships with tests.
- UI strings live in `src/i18n/`, with both `zh` and `en` entries.
- Assets: art is original (pixel SVG drawn in code). Fonts are OFL/permissive with their license file included; audio is synthesized or CC0 with attribution.
