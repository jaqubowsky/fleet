# Quality questions

The engineering-quality axis asks these of every diff, after the repository's own standards.

- **The repo overrides.** Where a documented repo standard endorses what a question would flag, do not ask it.
- **A judgement with its cost.** A finding names a pro and a con, or a measurement. Skip what tooling enforces.

1. **Role.** State in one sentence, without "and", what each hook, component, function or module the diff adds or grows is for. Needing two sentences means two roles. For a module, imagine its folder deleted and count the errors and silent stumps left.
2. **Written once.** Each added rule, constant and data shape exists in one place, also across server and client. Share technical code. Copy domain code that can change independently. Extract a third copy with the same reason to change. The clone list holds machine-found pairs, including code outside the diff.
3. **Place.** A computation sits in a tested pure function outside its calling component or handler. A type sits beside its one consumer, or at the seam its consumers share.
4. **State.** No stored value derives from another, no fact is stored twice, and no two fields can contradict each other. Mutually exclusive states are a union, not optional fields or flags. For an entity or type the diff grows, invent a rule joining the new attribute to an old one and see whether it sounds absurd.
5. **Already there.** Name the repository code or existing dependency that already does the job.
6. **One switch.** Flag branching on the same type or value in several places, or a string where a domain type would name the values.
