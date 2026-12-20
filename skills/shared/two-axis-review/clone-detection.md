# Clone detection

How step 2 collects clone evidence. Duplication is the one quality question a tool answers better than a reader, and the one a reader misses in the direction that matters: code in the diff that repeats something already sitting elsewhere in the repo, outside the diff.

Run the detector once, in the skill, before the reviewer is called, into the evidence directory the skill names:

```bash
bash <skill dir>/scripts/clone-scan.sh <range> "<the evidence directory from step 2>" [root...]
```

`<range>` is the one `changed.txt` used: `<base>...<head>`, or `HEAD` for uncommitted work. With no root it scans the whole repository; in a repository where that takes too long, name the source directories the change and its likely twins live in, such as `apps packages`. It writes `hunks.txt`, `pairs.tsv` with every pair jscpd found, and `clones.txt` with each pair one side of which overlaps a changed hunk, with paths from the repository root however the scan was narrowed. `clones.txt` is what the brief pastes; `pairs.tsv` shows what the filter dropped.

## Four rules bind this step

- **Evidence, not verdict.** jscpd matches tokens; DRY is about knowledge. Two token-identical blocks living in two bounded contexts are two pieces of knowledge and stay copied. When that is the call, the finding says so, so the next review doesn't raise it again.
- **Rule each pair with one test**: share technical code, copy domain code even when identical today, and ask whether the two sides can change independently. A pair that can is two pieces of knowledge. The unit that is safe to share is a policy or a calculator before a whole handler.
- **At least one side in a changed hunk.** A clone pair outside the changed lines is pre-existing and out of scope, even inside a file the diff touched.
- **Skip what a machine wrote.** Generated clients, fixtures, snapshots, migrations, lockfiles.
