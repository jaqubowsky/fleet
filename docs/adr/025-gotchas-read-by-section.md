# Read a long gotchas file section by section

## Status

Accepted. Replaces the rule of [008](008-per-repository-runbooks.md) that a container reads each `gotchas.md` whole before the first gate, for a file that opens with a `Before you run` section.

## Context

One repository's `gotchas.md` reached 52 KB and 72 entries. Its containers read it whole before the first gate, as the rule said, and still walked into traps it describes: in the runs of 2026-11-16 to 2026-11-30 a container admitted five times that it had skipped an entry, as in "The runbook already says this (gotchas, line 174); I skipped it". The file is already split into sections by the kind of step, such as `Gates`, `Browser` and `Recordings`, and opens with a `Before you run` section, a table that names for each command the entry or section to read before it. The other seven runbooks hold between 1 KB and 21 KB and have no such sections.

## Decision

A `gotchas.md` that opens with a `Before you run` section is read by section: that section before the first command, and each other section before the first step of its kind. A `gotchas.md` without one is read whole before the first gate. The container rules carry both halves, and `rules/refs/artifacts.md` says how a long file is split, that an entry goes under the section of its step, and that an entry about a command gets its row in the table in the same edit.

The predicate is the opening section, not a size, so a container decides by looking at the first heading. The container reads whole sections and not only the entries the table names, because the table is kept by hand: in the long file above it names four sections whole and single entries of a fifth, and an entry with no row would otherwise never be read.

## Consequences

A container in the long runbook reads about 3 KB at the start and each section at the step it binds, the largest 18 KB. A task that never opens a browser never reads the browser section. An entry filed under the wrong section is read too late, so the run that adds an entry picks its section. The check is the count of admitted skips per ticket before and after, from the transcripts.
