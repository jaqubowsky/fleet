# Extracting a transcript

Never `cat` a transcript. Slice with jq `.[0:N]`, capturing `input_line_number` before filtering.

## Finding the sessions

Filter by day or sandbox name:

```bash
setopt nullglob
stat -f '%Sm %z %N' -t '%F_%T' ~/.claude/projects/*/*.jsonl ~/.pi/agent/sessions/*/*.jsonl ~/.fleet/tasks/*/*/logs/sessions/*.jsonl ~/.fleet/tasks/*/*/logs/sessions/projects/*/*.jsonl ~/.fleet/bench/runs/*/*/*/logs/sessions/projects/*/*.jsonl | awk '$1 ~ /^<YYYY-MM-DD>/' | sort
```

Containers record how turns went in `~/.fleet/tasks/<repo>/<sandbox>/friction.md`, one `## ` entry per thing, some with `Quote:`. List them with the same `stat`.

For where time went, first sum `.time` in closed tasks' `~/.fleet/tasks/<repo>/*/logs/usage.json` over the window: `working_ms`, `waiting_for_steer_ms`, `waiting_for_job_ms`, `away_ms` (waits of four hours or more).

Transcript times are UTC and git times local; convert before comparing.

## pi (`~/.pi/agent/sessions`, `~/.fleet/tasks/*/pi-*/logs/sessions`)

`session` holds `cwd`; `model_change` holds `provider` and `modelId`. `.message.role` is `user`, `assistant` or `toolResult`. Calls are `toolCall` parts with `arguments`.

Guard denials are `toolResult` entries naming the policy reason. Skill loads are `read` calls on `SKILL.md`. Commit subjects are in `bash` arguments.

## Claude Code (`~/.claude/projects`, `~/.fleet/tasks/*/claude-*/logs/sessions`)

`.message.content` is a string or an array of parts, including `tool_use` and `tool_result`. `.message.model` names the model. `instructions` attachments list `.files`.

Skill loads are `Skill` calls or `Read` calls on `SKILL.md`. Briefs are `Agent` inputs; written code is `Edit` and `Write` inputs.

### Condensing many transcripts

Condense more than a couple of Claude transcripts to text before reading or delegating, including `<session id>/subagents/*.jsonl`. Loop over paths listed in `<scratchpad>/files.txt`, since the guard refuses globs or variables that could expand to the fleet's config:

```bash
jq -r -f <this skill>/scripts/condense.jq "$f" > "<scratchpad>/condensed/<name>.txt"
```

[`../scripts/condense.jq`](../scripts/condense.jq) prints one line per event: `L<source line> <time>`, then `U:`, `A:`, `T <tool>:`, `R:`, `R!ERR:`, `SYS` or `ATT`. A line break inside a field prints as ` ⏎ `.

Before counting a resumed or forked session with its original, cut the original at the first time the later one repeats.
