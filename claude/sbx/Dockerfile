# syntax=docker/dockerfile:1
FROM docker/sandbox-templates:claude-code-docker

LABEL com.docker.sandboxes.start-docker="true"

ENV GIT_TERMINAL_PROMPT=0

{{toolchain}}

ARG UPDATE_BUST=0
RUN claude update \
 && find /home/agent/.local/share/claude/versions -type f \
      ! -samefile "$(readlink -f "$(command -v claude)")" -delete

COPY --from=claude-home --chown=agent:agent CLAUDE.md /home/agent/.claude/CLAUDE.md
COPY --from=claude-home --chown=agent:agent rules/    /home/agent/.claude/rules/
COPY --from=claude-home --chown=agent:agent refs/     /home/agent/.claude/refs/
COPY --from=claude-home --chown=agent:agent skills/   /home/agent/.claude/skills/
COPY --from=claude-home --chown=agent:agent agents/   /home/agent/.claude/agents/
COPY --from=claude-home --chown=agent:agent fleet/    /home/agent/fleet/

ARG CODERABBIT_VERSION=0.9.5
ARG CODERABBIT_INSTALLER_SHA256=5559c3df63dbf759c4e0b915dee6ce0df15f307b5bcb2ffaa400042064b46232

RUN curl -fsSL "https://cli.coderabbit.ai/releases/$CODERABBIT_VERSION/install.sh" -o /tmp/coderabbit-install.sh \
 && echo "$CODERABBIT_INSTALLER_SHA256  /tmp/coderabbit-install.sh" | sha256sum -c - \
 && CODERABBIT_VERSION="$CODERABBIT_VERSION" sh /tmp/coderabbit-install.sh </dev/null \
 && rm /tmp/coderabbit-install.sh \
 && /home/agent/.local/bin/coderabbit --version

RUN playwright-cli install --skills -g \
 && test -r /home/agent/.claude/skills/playwright-cli/SKILL.md

COPY --chmod=0755 container/base-worktree.sh /usr/local/bin/base-worktree
COPY --chmod=0755 container/ci-wait.sh /usr/local/bin/ci-wait
COPY --chmod=0755 container/reply-threads.sh /usr/local/bin/reply-threads
COPY --chmod=0755 container/touched-comments.sh /usr/local/bin/touched-comments
COPY --chmod=0755 <<'EOF' /usr/local/bin/sbx-claude-hook
#!/bin/sh
EOF

COPY settings.json    /etc/claude-code/managed-settings.json

COPY --from=claude-home --chown=agent:agent git/ /home/agent/
