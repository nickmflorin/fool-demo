---
description:
  'Never commit a secret or an env file; a leaked credential is rotated, never deleted in a
  follow-up commit'
paths:
  - '**/*'
select:
  acts: ['fence', 'design-document']
  text: ['string']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['security.secrets']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/secrets.md -->

# Secrets

Never commit a secret: an API key, a token, a password, a private key, a connection string carrying
credentials. Never commit a `.env` file of any kind.

- `.gitignore` already covers them: `**/.env` and `**/.env.*`, with `!**/.env.example` as the single
  exception. The suffixed forms matter as much as the bare one (`.env.local` is a real override,
  `.env.bak` is what an editor leaves behind).
- **A `.env` that is not ignored is a defect in the pattern, never permission to commit the file.**
- **Never run `git add -f` on a `.env` file.**
- **A credential belongs in the environment, read through configuration, with only its name in the
  source.**

A credential belongs in the environment, read through configuration, with only its name in the
source:

```typescript
// Disallowed: the key is in the repository, and stays in history after it is edited out.
const stripe = new Stripe('sk_live_1234567890123');

// Correct: the source names the variable; the value lives in the environment.
const stripe = new Stripe(config.getOrThrow<string>('STRIPE_SECRET_KEY'));
```

What does get committed is `.env.example`: every variable the workspace reads, with descriptive
placeholder values and no real ones. Add a variable there in the same change that adds it.

- **Commit `.env.example` with every variable the workspace reads, carrying descriptive placeholder
  values and no real ones.**
- **Add a variable to `.env.example` in the same change that adds it.**

```bash
# .env.example
# Correct: the placeholder names what belongs there, and nothing in it is a real value.
STRIPE_SECRET_KEY=your_stripe_secret_key_here

# Disallowed: a truncated real key, which still commits part of a live credential.
STRIPE_SECRET_KEY=sk_live_51H...
```

## A Committed Secret Is Rotated, Not Deleted

- **Treat a credential as compromised from the moment it is committed, and rotate it at the provider
  before anything else.**
- **Never treat a follow-up commit that deletes a committed credential as the fix, since it stays
  readable in history and is already distributed where the branch was pushed.**
- **Say what was exposed and for how long, rather than quietly amending.**

Treat a credential as compromised from the moment it is committed, and in this order:

1. Rotate it at the provider.
2. Clean the tree. Deleting it in a follow-up commit leaves it readable in history, and already
   distributed where the branch was pushed.
3. Say what was exposed and for how long, rather than quietly amending.
