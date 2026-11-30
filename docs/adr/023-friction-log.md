# Let a container write down what the harness cost it

## Status

Accepted.

## Context

The harness learns about its own friction only from an audit of session transcripts, which the person orders and which reads megabytes to find a handful of losses. The container that lost the rerun knows it at the moment it happens. Teams that let an agent report such losses found the reports useful and unreliable at once: Lovable's "vent" tool gave about one mergeable fix per five messages at a false-positive rate near 50%, and one agent sent 43 reports within minutes; PostHog verifies every cluster of its agents' answers before fixing anything, and writes "We can't trust agents at face value". On 2026-11-30 the person asked for a document containers write to after a run with what annoyed them about the harness.

## Decision

Before its closing message, a container turn appends to `friction.md` in its task directory anything about how the work went that it would tell whoever maintains the setup: what did not work, what slowed or annoyed it, what it would do better, or anything else. One entry per thing, in the container's own words, with a verbatim quote from the turn's own output when there is one. The entry has no categories and no fixed fields, because a closed list narrows what a container reports to what the list foresaw. A turn with nothing to say writes nothing.

The file lives in the task directory, one per task, because parallel containers of one repository would overwrite each other in a shared file. The shared view is the glob the audit reads, `~/.fleet/tasks/*/*/friction.md`.

An entry is a candidate. Skill `audit-harness` reads the entries first, finds each quote in that task's transcript, weighs an entry without a quote against what the runs show, and merges entries that share a cause. Nothing turns an entry into a change without that audit and the person's word. No text a container reads says that the audit follows.

## Consequences

Every container carries one more sentence of rules, and a turn with something to say spends a few lines before it closes. The file takes project matters too, so it overlaps `boy-scout-rule`, which still corrects the project notes themselves. About half of the entries will not survive the audit, by the figures above, so a change made straight from the file would do harm. The file holds no state the harness reads back, so deleting one loses only candidates. The check for whether this pays is the share of entries an audit confirms and the findings it would have missed without them.
