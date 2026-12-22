---
name: running-the-app
description: 'Start and stop the app in this container through the shared runbook, and keep the runbook true for the next container. Use whenever the app or a service it needs has to run: an e2e suite, a repro, a walk of its screens, a manual check.'
---

# Running the app

## Start

Run `run.sh start`, else the repository's own script. Once the URL answers, write missing `run.sh` (`start`, `stop`) and `run.md` before continuing.

## Keep the runbook true

Record confirmed start facts immediately; remove obsolete workarounds.

## Stop

`run.sh stop`, then request each port. Remove start's lines: `sudo sed -i '/<pattern>/d' /etc/sandbox-persistent.sh`.
