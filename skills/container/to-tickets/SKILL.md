---
name: to-tickets
description: 'Break work down into tracker tickets. Use only when the user explicitly asks for tracker tickets or a breakdown of work for the tracker.'
---

# To tickets

Write only tickets: to the tracker if your seat may, else in the reply.

## Process

1. **Read what exists**: any analysis, the passed reference, `docs/PRD.md` (serve a capability it names, keep its constraints), the written standards. Note every source, including prior art.

2. **Settle the product decisions.** Each needs a source or answer that settled it. If one is unsettled, stop before any ticket and ask the user.

3. **Cut the slices.** Cut small, so each commit reads as one change: one behaviour per ticket, still a complete path through every layer, acceptable in one sitting. Two behaviours sharing a router and test file are two tickets, the second blocked by the first. Name for each the tickets that must be done before it starts. Sequence wide refactors as expand, migrate in batches, contract.

4. **Confirm the split.** Show the numbered list (title, blocked by, what it delivers) and ask about size and order until the user approves.

5. **Write the tickets** blockers first, following `spec/ticket.md`, else {{refs.ticket}}. Point to each source in one line, never summarise. Leave out file paths and code snippets, which go stale; a snippet that encodes a decision stays, trimmed to it.
