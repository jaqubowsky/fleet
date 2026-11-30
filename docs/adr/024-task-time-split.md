# Split a task's time into working and waiting

## Status

Accepted. Adds to the `logs/usage.json` of [005](005-runtime-analytics.md), whose running time stays container uptime with the waits inside it.

## Context

A container's running time says how long it was up, not how long the agent worked. An audit of 61 containers of one repository over 2026-11-16 to 2026-11-30 had to read every transcript to learn where the hours went, and found that a container waits longer for its next steer than for CI. The person had said five times in that window that the work felt slow. No number a task leaves behind showed it.

## Decision

`fleet down` writes `time` into `logs/usage.json`, for pi and Claude alike, from the session transcripts of the task:

- `waiting_for_steer_ms`: from the end of a turn to the next message a person or the host typed
- `waiting_for_job_ms`: from the end of a turn to the wake a background job sent, such as a CI watch or a background sub-agent
- `away_ms`: either wait when it lasts four hours or more, such as a night
- `working_ms`: the rest of the time the transcripts cover

A turn ends where the transcript says so: Claude's `turn_duration` line, and a pi reply whose `stopReason` is anything but `toolUse`. A wait is counted only when a prompt closes it, so a turn the agent resumes on its own stays work. A command that blocks inside a turn is work, however long it takes, because the transcript cannot tell a slow build from a foreground wait. A sub-agent running while the main session waits for it adds nothing: its time is already the main session's wait. A resumed session repeats the earlier one's lines, and each wait counts once.

`fleet down` prints the four numbers in minutes on one line.

## Consequences

The four numbers of the 61 containers above, computed by this code, are 99.6 hours working, 71.5 waiting for a steer, 36.9 waiting for a background job and 552.4 away. They are the baseline for any change meant to shorten the waits. The earlier audit's 65.3 hours came from a different measure, pauses over two minutes between any two transcript lines, and the two do not compare.

Four hours is a convention. A person who answers after five hours counts as away, and a steer that arrives after three hours of the person's lunch and meetings counts as waiting. A Claude turn that an interrupt ends writes no `turn_duration` line, so the pause after it counts as work: 3 of 934 prompts in the window above. The pi side is tested on fixtures shaped like the pi transcripts of September and October 2026 and has no recent run behind it.
