# The Seeker’s Academy

Read [the approved master specification](The_Seekers_Academy_Codex_Master_Prompt.md) before altering requirements. Use [MEMORY.md](MEMORY.md) for current implementation decisions and the acceptance report for verified results.

- Use npm and Node 24. Keep Worker, API and client assets on one origin. Keep Wrangler as the configuration source and use D1 local emulation during development.
- Use fictional fixtures exclusively. Keep tokens, recovery codes, private exports and student information out of commits, screenshots and logs.
- Prefer targeted source searches. Keep private banks, source PDFs, databases, credentials and build output out of indexes.
- Apply role and student scope in Worker queries. Keep API responses private and out of Service Worker caches.
- Store real teaching events only. Daily subject quotas, missing-subject indicators and rankings are outside the approved model.
- Keep money in integer paisa, business dates in Asia/Karachi and history in migrations and ledgers.
- Run the checks in [docs/TESTING.md](docs/TESTING.md). Owner approval is required before any Cloudflare deployment, production credential use or production resource changes.
