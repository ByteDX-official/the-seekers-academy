# Development memory

- The repository started with a README, the master specification and two original PNGs. Their bytes are preserved under `public/assets/branding`. Code Minor is the square cyan/magenta poster. The academy is the portrait navy/gold poster with Sir Hamza.
- Local URL is `http://localhost:5173`. Wrangler migrations and Vite preview share `.wrangler/state`. Browser tests use a separate temporary D1 store.
- The official Cloudflare Vite plugin is pinned to the 1.x line to retain native Wrangler configuration support. Plugin 2.0.3 rejected the approved Wrangler-only configuration. The lockfile records all tested versions.
- Owner access uses WebAuthn with required user verification and a one-time high-entropy offline recovery code. Activation invitations use QR plus fragment links and an in-app paste flow for isolated installed browsers.
- Fees use a family-level receipt scoped down to authorized allocations for each guardian. Paid-through suppresses whole cycles beginning on or before the supplied date. Set the billing start or record an explicit opening balance for a mid-cycle migration.
- Public achievements and course offerings start empty. The supplied posters remain promotional artwork. Course and class listings in the application are populated only through owner settings.
- See [docs/ACCEPTANCE_REPORT.md](docs/ACCEPTANCE_REPORT.md) for tested checks, remaining work and staging evidence required.
