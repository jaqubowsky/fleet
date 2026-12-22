# Doubles

- A private, in-process, deterministic collaborator stays real. A shared or volatile dependency gets a double: a cache shared between tests does, a database with a fresh container per test does not
- Prefer a hand-written fake that holds state, and assert on what it holds: `expect(await orders.byId(id)).toMatchObject(...)`, never `expect(orders.save).toHaveBeenCalledWith(order)`
- A stub only feeds data in; never assert on it
- Assert a call only when the call is the behaviour, with no return value or reachable state to show it: an email sent, an external system notified. Count or order only when it is the rule, such as charging a card once
- A mock that returns a mock describes a call graph: narrow the dependency to a function type in the slice's own words, passed in from the composition root
