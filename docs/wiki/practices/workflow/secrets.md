<!-- Rule-sync: fd14e74f26ec -->

# Secrets

Credentials never enter the repository, and one that does is rotated rather than deleted.

## Content

A secret in git is not a file that can be removed. It is a distributed disclosure: the object stays
in history after the working tree is cleaned, every clone and every fork holds a copy, and if the
branch was pushed, so does the host. The interval between committing a key and noticing is measured
in whatever the credential can do in that time.

That asymmetry is why the ban on committing a credential is an absolute rather than a practice with
exceptions: a leak is cheap to prevent and impossible to undo.

### What Belongs Here

This page sets what never gets committed, what gets committed in its place, and what happens when a
credential lands anyway.

### What Does Not

One neighboring subject has a page of its own:

- **How configuration is loaded and validated at runtime**:
  [Environment Variables](../code-quality/environment-variables.md)

This repository deploys nothing, so no page covers a secrets manager for production values.

## Nothing Credential-Bearing, and No `.env` at All

Never commit an API key, a token, a password, a private key, or a connection string carrying
credentials. Never commit a `.env` file of any kind.

The ignore patterns already exist and are deliberately broader than the bare filename:

```gitignore
**/.env
**/.env.*
!**/.env.example
```

The suffixed forms matter as much as the bare one. `.env.local` is a real Vite and React Router
override, and `.env.bak` and `.env.save` are what editors and scripts leave behind. `**/.env` alone
matches none of them, so a backup of a populated `.env` would stay committable, which is exactly how
a secret gets in.

A `.env` variant that is not ignored is a defect in the pattern, to be fixed in `.gitignore`. It is
never permission to commit the file, and `git add -f` on one is never correct.

## The Source Names the Variable, Not the Value

A credential belongs in the environment, read through configuration, with only its name in the
source:

```typescript
// Disallowed: the key is in the repository, and stays in history after it is edited out.
const stripe = new Stripe('sk_live_1234567890123');

// Correct: the source names the variable; the value lives in the environment.
const stripe = new Stripe(config.getOrThrow<string>('STRIPE_SECRET_KEY'));
```

The same holds for anything else the repository renders: a compose file, a CI workflow, a seed
script, a fixture. A value that would be dangerous in production is dangerous in a test fixture too,
because nothing distinguishes them once they are both public.

## `.env.example` Is the Committed Artifact

What does belong in the tree is `.env.example`: every variable a workspace reads, with descriptive
placeholder values and no real ones. `your_stripe_secret_key_here` is the placeholder shape the
repository uses (`docs/wiki/practices/documentation/prose-style.md` owns it), and `<KEY>`, `xxx` and
a truncated real value are never used:

```bash
# .env.example
# Correct: the placeholder names what belongs there, and nothing in it is a real value.
STRIPE_SECRET_KEY=your_stripe_secret_key_here

# Disallowed: a truncated real key, which still commits part of a live credential.
STRIPE_SECRET_KEY=sk_live_51H...
```

Adding a variable means adding it to the example in the same change. Otherwise the next
contributor's environment is missing it, and the failure arrives as an unrelated runtime error.

## A Committed Secret Is Compromised

Deleting the secret in a follow-up commit removes it from the working tree and leaves it in history,
readable by anyone with the repository. If the branch was pushed, it has already been distributed
and may already be indexed.

Treat the credential as compromised from the moment of the commit:

1. **Rotate it at the provider first.** This is the step that actually ends the exposure, and
   everything else is cleanup.
2. **Then clean the tree**, and rewrite history if the exposure warrants it.
3. **Say what was exposed and for how long.** A quiet amend leaves the next person believing the key
   is still good.

The ordering is the whole point. Cleaning history first, or instead, produces a repository that
looks fine and a credential that still works.
