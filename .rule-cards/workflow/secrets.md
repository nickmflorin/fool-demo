<!-- Generated from .rule-library/workflow/secrets.md by `yarn rules:build` — edit the library file, never this one. Rule body: fd14e74f26ec -->

# Secrets

Never commit a secret: an API key, a token, a password, a private key, a connection string carrying
credentials. Never commit a `.env` file of any kind.

A credential belongs in the environment, read through configuration, with only its name in the
source:

What does get committed is `.env.example`: every variable the workspace reads, with descriptive
placeholder values and no real ones. Add a variable there in the same change that adds it.

- **A `.env` that is not ignored is a defect in the pattern, never permission to commit the file.**
- **Never run `git add -f` on a `.env` file.**
- **A credential belongs in the environment, read through configuration, with only its name in the source.**
- **Commit `.env.example` with every variable the workspace reads, carrying descriptive placeholder values and no real ones.**
- **Add a variable to `.env.example` in the same change that adds it.**

## A Committed Secret Is Rotated, Not Deleted
- **Treat a credential as compromised from the moment it is committed, and rotate it at the provider before anything else.**
- **Never treat a follow-up commit that deletes a committed credential as the fix, since it stays readable in history and is already distributed where the branch was pushed.**
- **Say what was exposed and for how long, rather than quietly amending.**

Full rule: .rule-library/workflow/secrets.md
