# Clone detection

Before calling the reviewer in step 2, run the detector once:

```bash
bash <skill dir>/scripts/clone-scan.sh <range> "<the evidence directory from step 2>" [root...]
```

`<range>` is the one `changed.txt` used: `<base>...<head>`, or `HEAD` for uncommitted work. No root scans the whole repository; if that takes too long, name the source directories of the change and its likely twins.

Paste `clones.txt` into the brief: pairs overlapping a changed hunk. `pairs.tsv` holds every pair found. The script also writes `hunks.txt`.

## Four rules bind this step

- A clone pair is evidence, not a verdict.
- Share technical code. Copy domain code, even when identical, if the sides can change independently, and say so in the finding. Share a policy or calculator before a whole handler.
- Ignore pairs with no side in a changed hunk.
- Skip machine-written code: generated clients, fixtures, snapshots, migrations, lockfiles.
