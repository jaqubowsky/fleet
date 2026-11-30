# Let a container write down what the harness cost it

## Status

Accepted.

## Context

The harness learns about its own friction only from an audit of session transcripts, which the person orders and which reads megabytes to find a handful of losses. The container that lost the rerun knows it at the moment it happens. Teams that let an agent report such losses found the reports useful and unreliable at once: Lovable's "vent" tool gave about one mergeable fix per five messages at a false-positive rate near 50%, and one agent sent 43 reports within minutes; PostHog verifies every cluster of its agents' answers before fixing anything, and writes "We can't trust agents at face value". On 2026-11-30 the person asked for a document containers write to after a run with what annoyed them about the harness.

## Decision

A container turn that lost a rerun, a wait or a stop to the harness itself appends an entry to `friction.md` in its task directory before its closing message: what happened, a verbatim quote from the turn's own output, the cost and, where it can name one, the place in the harness that would have prevented it. At most three entries a turn. A fact about the project stays with `boy-scout-rule` and the project notes.

The file lives in the task directory, one per task, because parallel containers of one repository would overwrite each other in a shared file. The shared view is the glob the audit reads, `~/.fleet/tasks/*/*/friction.md`.

An entry is a candidate. Skill `audit-harness` reads the entries first, finds each quote in that task's transcript, and merges entries that share a cause. Nothing turns an entry into a change of the harness without that audit and the person's word.

## Consequences

Every container carries one more sentence of rules, and a turn that hit the harness spends a few lines before it closes. About half of the entries will not survive the audit, by the figures above, so a change made straight from the file would do harm. The file holds no state the harness reads back, so deleting one loses only candidates. The check for whether this pays is the share of entries an audit confirms and the findings it would have missed without them.
