# Let the host profile set whether a fetch asks

## Context

The host guard asks the person before every `git fetch` and `git pull`, in every repository. The `autoMEE/flowMEE` overlay's `## Host autonomy` section tells the host to run `git fetch origin main` and `git merge-tree` right before each push it makes without asking, so each of those lands stopped at the fetch dialog. On 2026-12-10 the person asked for the fetch to run on its own in flowMEE: "da sie to zrobic konfigurowalne zeby np we flowMEE bylo na auto zamiast ask?".

## Decision

The host seat of a repository profile in `repos.json` takes an optional `fetch` level, `human` or `auto`. At `human`, or with the field absent, the guard asks before each fetch or pull, as before. At `auto`, the guard drops that dialog, and the command gets the verdict the rest of the policy gives it. The guard picks the profile by the `origin` of the working directory, like the push and pull request levels. `fleet profile <repo>` prints the level on the host's `fetch` line.

The level lives in `repos.json`, not in the overlay, because it is a level the guard enforces on its own, like `push` and `down`, and `repos.json` stays the person's alone.

## Considered options

- Let a `## Host autonomy` section in the overlay also cover fetches. Rejected: that section is a sentence of judgement about landing (ADR 020), and the guard would have to read prose to decide a fetch.

## Consequences

A fetch at `auto` reaches the remote with no person in the loop, which only reads from it. A compound command still gets every other rule of the policy, so a fetch chained to a force push is still refused. `git -C <dir> fetch` is judged by the profile of the session's working directory, not of `<dir>`.
