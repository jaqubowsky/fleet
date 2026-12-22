---
name: tdd
description: 'Writing, changing or reading a test, or reproducing a bug. Use before the first test of a feature, ticket or fix, on a bug report, when a red test has to be diagnosed, and when green arrives on the first run.'
---

# Test-Driven Development

## What to test, and where

- A test covers one behaviour through a public interface and survives a refactor that keeps the behaviour. Short name that reads like a user story, no Gherkin. Arrange, act and assert are blank-line sections with no comment labels
- Test at the lowest existing public seam that can still fail on the behaviour: the one the accepted analysis or ticket names, else the interface its callers use. Write the seams down before the first test. None low enough -> test higher, up to e2e, and name the doubles it forced. Ask only when a seam would change scope or a contract
- Expected values come from outside the code: the spec, the ticket, a worked example
- A test that something does not happen is paired with one where the trigger fires and it does
- Only a shared or volatile dependency gets a double: [mocking.md](mocking.md)

## The loop

1. One failing test, then only the code that passes it, then the next. A bug starts with its regression test
2. Every right red leaves a log, the review's only evidence that the test can fail: `logs/tdd-<ticket>/<test-name>.log` where your seat's rules keep outputs, or named in your reply when they keep none
3. Green on the first run proves nothing yet: break the behaviour, rerun, revert the break. Red means the behaviour already exists, so say so and keep the test. Still green means the test misses it, so fix the test first. A green repro of a bug has not reproduced it: change the setup until it fails the way the report says
4. A red test accuses the code, not itself: [red.md](red.md) is the procedure for every failure
5. Refactor after green, before the gate
