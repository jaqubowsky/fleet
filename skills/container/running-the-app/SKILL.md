---
name: running-the-app
description: 'Start and stop the app in this container through the shared runbook, and keep the runbook true for the next container. Use whenever the app or a service it needs has to run: an e2e suite, a repro, a walk of its screens, a manual check.'
---

# Running the app

## Start

1. With `run.sh` in the runbook: `run.sh start` brings the app up and prints the URL. `run.md` says what the script does, where credentials come from and why each workaround exists. Done when the URL answers.
2. With no `run.sh`: start with the repository's own script. Once the URL answers, write `run.sh` (`start` prints the URL, `stop` frees the ports) and `run.md` before the work that needed the app goes on, so the next container does not work it out again.

## Keep the runbook true

A fact about starting the app that the runbook lacks or contradicts, such as a service left down, an env variable or a port, goes into `run.sh` or `run.md` the moment it is confirmed. A workaround the start does not need comes out.

## Stop

`run.sh stop`, then a request to each port. Done when none answers. Remove the lines the start added with `sudo sed -i '/<pattern>/d' /etc/sandbox-persistent.sh`; plain `sed -i` fails there.
