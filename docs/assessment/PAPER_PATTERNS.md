# Paper patterns

The starter custom pattern has five MCQs at one mark, five short-format questions at two marks and two long-format questions at five marks. The default total is 25. Subject-specific types such as comprehension, grammar and essay can occupy the relevant configured groups.

Each section contains instructions and one or more independently constrained groups. A group specifies how many items are shown, how many a learner must attempt, eligible types, marks and optional chapters. Example: eight displayed, any five required, two marks each gives ten attempted marks. Use separate groups for compulsory and optional portions. Marks in this release must match the item's suggested marks. Nested either/or choices joining multiple separately numbered items are not modeled. Import linked material as a single question body when it must remain together.

Owners can name, edit, duplicate and archive custom patterns. A saved official board, model or mock pattern requires an inspected source and exact applicability. Official configurations ship with **zero** entries because the underlying documents could not be accessed. When a selected range cannot satisfy a reviewed pattern, widen the range or use a custom partial-syllabus practice pattern. An official pattern is never automatically approximated with a different one.

## Nested alternatives and ordered pairing

A section can combine ordinary `groups` with optional `choices`. Each choice has a title, an `attempt` count and two or more `options`. An option has a title, zero or more ordinary groups, and optional nested choices. Each option must contain questions. Options at one choice must have the same attempted mark total. A student attempts whole options, never a mixture of their constituent questions. Up to three choice levels are supported. The stored paper includes every option while the grade ledger uses only attempted marks.

Use `group.slots` as a list of one entry per displayed position, with `null` for an unrestricted position. Entries can narrow to specified types and known textbook coordinates. Multiple coordinates are alternatives for matching. All references in each question must fit the position. This represents alternating or grouped topic assignments and nested structured alternatives. Constraints are enforced when selecting manually, replacing, or making equivalent sets. No provincial pairing rules ship without verified current evidence. Advanced configurations are loaded using the versioned JSON import.
