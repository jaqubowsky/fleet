# Handling a red test

Before any edit, quote the failure and name its cause:

- the production code is wrong, the default
- the expectation is wrong: only when its value has no source. A value from the spec, the ticket or the user is not wrong because the code disagrees. A wrong expectation is a stop, not an edit: quote its source, say what you now believe the rule is, and ask
- the test is broken and never reached the behaviour, judged by where the stack trace was raised, not by the exception's name. The fix leaves every assertion as it was, and is reported beside the rerun

While red, nothing that makes the test unable to fail: an expected value copied from the output, a loosened matcher, a deleted assertion, a swallowed crash, `.skip`, `.only`, a longer timeout, a sleep, a snapshot of the current output.

The right red fails at the assertion, or inside production code on the path under test, with the values you predicted.

Two failed attempts at the same red and you stop: report the output, the diagnosis and the options.
