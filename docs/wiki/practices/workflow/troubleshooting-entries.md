<!-- Rule-sync: 3859cd87e00c -->

# Troubleshooting Entries

<!-- illustrative-paths: docs/wiki/reference/local-development/troubleshooting.md -->

This page argues why a local failure whose fix no commit can carry earns a written entry, and why
one whose fix a commit _can_ carry earns none.

## Content

Every repository accumulates failures that are nobody's bug. A Node major that drifted, a port
another application claimed, a Docker memory limit set for a smaller project, a credential that
expired, a sparse checkout that predates a workspace: none of these is a defect in the code, and no
commit can fix any of them for the next person who hits them. What a commit can do is write down
what the failure looked like and what resolved it.

A troubleshooting catalogue is where those failures are written down. It is a living document rather
than a finished one, and it grows by one entry at a time as real failures are hit by real people.

### What Belongs Here

This page decides when a failure earns an entry, when it does not, and how the entry is written so
that the next person finds it.

### What Does Not

A neighboring subject has a page of its own:

- **How a document's sections are grouped**:
  [Section Structure](../documentation/section-structure.md)

## The Test Is Whether the Repository Can Fix the Problem

An entry is owed whenever a local failure costs real time and its fix is not something a commit to
this repository can carry. Ask one question when such a failure is resolved: could a commit to this
repository have prevented it for everyone?

Where the answer is yes, that commit is the response and no entry is written. A missing environment
variable belongs in the `.env.example` that names it. A step nobody could have guessed belongs in
the getting-started page that omitted it. A confusing failure belongs in a check that reports it
clearly. Writing an entry instead of making that change converts a fixable defect into permanent
folklore, and the entry then keeps everyone from noticing that the problem was fixable at all.

Where the answer is no, the entry is the only thing that can carry the answer forward. A failure
whose fix no commit can carry is resolved by one of these:

- A version changed on the machine
- A package installed outside the manifests, or a system dependency
- A setting on the machine, such as a Docker resource limit, a port freed, a shell profile, or a git
  configuration like a sparse checkout
- A credential created or refreshed
- An order of operations nothing in the repository enforces

```markdown
<!-- Disallowed: the fix is a line `.env.example` could carry, so the entry tolerates a defect. -->

#### The Seed Fails With `DATABASE_URL is not set`

`.env.example` does not list `DATABASE_URL`, so add it to `.env` by hand.

<!-- Correct: the fix is a setting on the machine, which no commit can carry. -->

#### The Database Container Exits With `address already in use`

Another Postgres already holds the port on this machine. Stop it, then start the container again.
```

The distinction between a failure the repository can fix and one it cannot matters more than it
looks. A catalogue that admits everything becomes the place defects go to be tolerated, and each
entry describing how to live with a bug is a bug nobody will now fix.

## The Heading Is the Symptom

Write the entry the way the failure presented itself rather than the way it was eventually
understood. By the time an entry is written its author knows the cause, and the temptation is to
file it under that cause, which is precisely the one thing the next reader does not have.

```markdown
<!-- Disallowed: the heading names the cause, which the reader does not have yet. -->

#### Corepack Is Not Enabled

<!-- Correct: the heading names what the reader sees, and the body supplies the cause. -->

#### Yarn Reports a Version Other Than 4.19.0

Corepack is not enabled, so a globally installed Yarn is answering instead.
```

A reader arrives holding an error message and nothing else. They search for the string in front of
them, so the heading is that string in the words they would use, and the body supplies the cause and
then the fix. Recording the error text verbatim is part of this: a paraphrase is not findable, and a
paraphrase is what an author who already understands the problem naturally writes.

Filing matters as much as wording. An entry placed where nobody looks is an entry nobody finds, and
a third entry sharing a subject with two others warrants a bucket of its own, per
[Section Structure](../documentation/section-structure.md).

## Recording a Failure Never Excuses Leaving It Reachable

An entry records a failure. Recording one never excuses leaving that failure reachable.

Where the same problem can also be made impossible, or made to report itself (a check, a hook, a
validator, a clearer default), that change is made alongside the entry rather than instead of it.
The contributing guide, `CONTRIBUTING.md`, states the same habit generally: fixing the problem is
the first question, and stopping it from recurring is the second and larger one.

The entry still earns its place once the guard exists. It serves whoever hits the failure before the
guard lands, and everyone who hits it on a machine the guard cannot reach.
