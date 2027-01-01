# Paper patterns

The current Mathematics 75-mark board pattern follows the revised 1266 chapter quotas and alternative groups. English and Urdu have separate 75-mark original practice patterns, using the reviewed subject-specific marks and choices. The source inventory explains each pattern's scope. The older practice catalogue keeps the 25-mark starter pattern with five one-mark MCQs, five two-mark short questions and two five-mark long questions. [Edition evidence and scope](PECTAA_2027_EDITION_RELEASE.md)

Each section contains instructions and one or more independently constrained groups. A group specifies how many items are shown, how many a learner must attempt, eligible types, marks and optional chapters. Displaying eight two-mark questions with any five required gives ten attempted marks. Official patterns require the bank item's configured marks. Custom patterns score the selected items using the owner's marks per question. Category chapters narrow the coverage selected in Setup. Import linked material as a single question body when it must remain together.

Owners can name, edit, duplicate and archive their custom patterns. A saved official board, model or mock pattern requires an inspected source and exact applicability. When a selected range cannot satisfy a reviewed pattern, widen the range or use a custom partial-syllabus practice pattern.

## Nested alternatives and ordered pairing

A section can combine ordinary `groups` with optional `choices`. Each choice has a title, an `attempt` count and two or more `options`. An option has a title, zero or more ordinary groups, and optional nested choices. Each option must contain questions. Options at one choice must have the same attempted mark total. A student attempts whole options, never a mixture of their constituent questions. Up to three choice levels are supported. The stored paper includes every option while the grade ledger uses only attempted marks.

Use `group.slots` as a list of one entry per displayed position, with `null` for an unrestricted position. Entries can narrow to specified types and known textbook coordinates. Multiple coordinates are alternatives for matching. All references in each question must fit the position. This represents alternating or grouped topic assignments and nested structured alternatives. Constraints are enforced when selecting manually, replacing, or making equivalent sets. No provincial pairing rules ship without verified current evidence. Advanced configurations are loaded using the versioned JSON import.
