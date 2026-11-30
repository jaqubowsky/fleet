# Read a long gotchas file through its own index

## Status

Accepted. Replaces the rule of [008](008-per-repository-runbooks.md) that a container reads each `gotchas.md` whole before the first gate, for a file that opens with a `Before you run` section.

## Context

One repository's `gotchas.md` reached 52 KB and 72 entries. Its containers read it whole before the first gate, as the rule said, and still walked into traps it describes: in the runs of 2026-11-16 to 2026-11-30 a container admitted five times that it had skipped an entry, as in "The runbook already says this (gotchas, line 174); I skipped it". The file already opens with a `Before you run` section, a table that names for each command the entry to read before it. The other seven runbooks hold between 1 KB and 21 KB and have no such section.

## Decision

A `gotchas.md` that opens with a `Before you run` section is read through it: the section before the first command, and each entry it names before the command or step it names. A `gotchas.md` without one is read whole before the first gate. The container rules carry both halves, and `rules/refs/artifacts.md` says what the section is and that an entry about a command gets its row in the same edit.

The predicate is the section, not a size, so a container decides by looking at the first heading.

## Consequences

A container in the long runbook reads about 3 KB at the start and one entry at a time after that. An entry that binds a step with no row in the table is never read, so the table has to stay complete, and the run that adds an entry adds the row. The check is the count of admitted skips per ticket before and after, from the transcripts.
