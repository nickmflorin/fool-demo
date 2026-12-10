---
description:
  'A local failure whose fix no commit can carry earns an entry in the troubleshooting catalogue,
  written as the symptom presented rather than as it was understood'
paths:
  - 'docs/wiki/reference/local-development/troubleshooting.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement', 'documentation.prose', 'documentation.structure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/troubleshooting-entries.md -->

# Troubleshooting Entries

<!-- illustrative-paths: docs/wiki/reference/local-development/troubleshooting.md -->

`docs/wiki/reference/local-development/troubleshooting.md` is owed an entry whenever a local failure
costs real time and no commit to this repository can carry the fix.

## What Earns an Entry

An entry is owed in these cases:

- **A failure resolved by a version changed on the machine earns an entry**, such as a Node major, a
  package manager, or a runtime the manifests do not install.
- **A failure resolved by a package installed outside the manifests earns an entry**, as does one
  resolved by a system dependency the repository assumes.
- **A failure resolved by a setting on the machine earns an entry**, such as a Docker resource
  limit, a port freed, a shell profile, or a git configuration like a sparse checkout.
- **A failure resolved by a credential created or refreshed earns an entry.**
- **A failure resolved by an order of operations nothing in the repository enforces earns an
  entry**, where the same steps in another order fail.
- **No entry is written for a failure whose real fix is a code change, a configuration change in the
  repository, a corrected document, or a new check.**
- **The catalogue never holds a workaround for a defect.**

## How an Entry Is Written

- **The heading is the symptom**, in the words a developer would use before they knew the cause. The
  body names the cause, then the fix.
- **Record the error text** exactly; a paraphrase is not findable.
- **File it in the bucket that owns it.** A third entry sharing a subject with two others warrants a
  bucket of its own, per `docs/wiki/practices/documentation/section-structure.md`.

```markdown
<!-- Disallowed: the heading names the cause, which the reader does not have yet. -->

#### Corepack Is Not Enabled

<!-- Correct: the heading names what the reader sees, and the body supplies the cause. -->

#### Yarn Reports a Version Other Than 4.19.0

Corepack is not enabled, so a globally installed Yarn is answering instead.
```

## Recording a Failure Never Excuses Leaving It Reachable

- **Where the same problem can also be made impossible, or made to report itself through a check, a
  hook, a validator or a clearer default, that change is made alongside the entry rather than
  instead of it.**
- **The entry stays once the guard exists.**
