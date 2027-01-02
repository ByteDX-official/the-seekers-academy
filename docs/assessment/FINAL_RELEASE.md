# Grade 10 assessment release review

The Owner generator defaults to Class 10, English-medium Mathematics and the applicable 2026–27 notice 1266. Choose a subject and chapters, enter a title, then use a reviewed pattern or adjust question counts. Preview supports individual replacement, saved drafts, print, PDF and editable DOCX. The original assessment approval and scheduling workflow remains available.

## Academic coverage

| Subject | Previous originals | Current originals | Eligible under 1266 |
| --- | ---: | ---: | ---: |
| Mathematics, English medium | 465 | 513 | 512 |
| English | 83 | 160 | 148 |
| Urdu | 124 | 229 | 195 |
| Total | 672 | 902 | 855 |

The 230 additions use the [verified editions and source inventory](PECTAA_2027_EDITION_RELEASE.md). Mathematics adds four questions in each of 12 exercise groups and raises retained exercise groups with selectable items from 23 to 34 out of 55. Individual exercise coverage is still uneven. English and Urdu draw on the retained lessons and prescribed grammar companions. Their papers are labelled original curriculum-aligned practice. Prescribed passages and verses are excluded from the question bank pending reuse clearance. The [coverage utility](../../scripts/assessment-data.mjs) command `node scripts/assessment-data.mjs release-2027` records the current inventory by lesson, medium, exercise, question type and eligibility.

## Performance

Authenticated 75-mark Mathematics generation uses the local production bundle, Miniflare and a fictional D1 instance. The benchmark includes session checks, D1, generation, audit writes, and response serialization. Each warm run uses 90 requests.

| Local metric | Previous edition commit | This change |
| --- | ---: | ---: |
| First authenticated session request | 20.66 ms | 27.87 ms |
| First authenticated generation | 59.55 ms | 53.18 ms |
| Warm authenticated generation, median | 27.23 ms | 17.85 ms |
| Warm authenticated generation, p95 | 40.02 ms | 34.19 ms |
| Workerd process CPU per warm generation | 23.78 ms | 15.67 ms |
| Warm session endpoint, median | 6.34 ms | 4.06 ms |
| Generated snapshot response | 91,188 B | 94,213 B |

The aggregate process CPU includes the local D1 emulator. Cloudflare Free plan CPU compliance requires approved environment verification. Reproduce locally with `npm run build` and `node scripts/assessment-benchmark.mjs dist/the_seekers_academy/index.js 90`. Candidate preparation is shared for an unchanged built-in bank, eligibility is memoized within a request, and scoped D1 reads are batched. Runtime AI and translation calls remain zero. The release adds no mandatory infrastructure. The local gzip-compressed Worker bundle grew from 289,425 to 304,443 bytes. The new question bank is packaged in the Worker and stays out of client assets and service-worker caches.

The migration regression applies existing migration 0011 to populated 0010 fixtures, compares earlier tables row for row, checks foreign keys and authenticates the original Owner session. TypeScript, ESLint, production build and all 51 Vitest tests passed. The full Playwright run passed the ten existing scenarios, including Owner and family privacy, accessibility and mobile checks. The release scenario passed its focused rerun with a short saved pattern for the two-copy specimen.

## Owner review and rollout

Review the 25-mark Mathematics multi-chapter paper, 75-mark PECTAA Mathematics paper, compact English and Urdu chapter papers, two-copy A4 paper and separate MCQ key. The samples use fictional data and remain outside Git. All six PDF and editable DOCX pairs were rendered and visually inspected. Both two-copy exports fit one A4 page. The separate key matches the final three MCQs. The 75-mark paper spans four A4 pages in both formats, with different PDF and LibreOffice page breaks. Use the [PowerShell release and rollback guide](DEPLOYMENT_GUIDE.md) to restage signed Android 1.0.1, verify a production backup, and apply existing migration 0011 only when approved and pending. Physical Android downloads and printing remain Owner checks.
