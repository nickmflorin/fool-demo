# ask-me

The `ask-me` skill puts the decisions a session has collected to the developer in one flow and
records what the developer decides. It runs only when the developer opens it, with `/ask-me` or a
request such as "what do you need from me", and it starts the work each answer chose in the same
turn.

## Sections

1. [The Decision Table Store](#the-decision-table-store): where the skill writes a decision table
2. [Questions Per Call](#questions-per-call): the setting that caps how many questions one prompt
   holds
3. [The Pending Count](#the-pending-count): the file the status line reads to show waiting
   decisions, which the `workflow/pending-decisions` rule governs

The flow itself (gathering, routing, asking, recording and reporting) is in the skill's own
instructions at `.claude/skills/ask-me/SKILL.md`, and this page carries only what those instructions
cannot say.

## The Decision Table Store

A decision table lives in the store's data directory, which git ignores and every checkout on the
machine shares, at `.store/.data.local/decisions/<slug>.md`, where the slug is the date and a short
topic. A table holds a set of like items, and the skill writes one only when the developer chooses a
table for that set or passes `--table`. The developer fills in its `Override` column locally.

## Questions Per Call

A prompt call holds at most the number the developer sets in `ASK_ME_QUESTIONS_PER_CALL`, and items
beyond it wait for the next call, which is made after the first answers arrive. The variable is read
from the environment of the shell the skill runs, so it is set in the `env` block of the developer's
`.claude/settings.local.json`:

```json
{
  "env": {
    "ASK_ME_QUESTIONS_PER_CALL": "2"
  }
}
```

The value the variable holds decides how many questions one call carries:

| Value                        | Effect                           |
| ---------------------------- | -------------------------------- |
| Unset, or not a whole number | A call holds four questions      |
| A whole number from 1 to 4   | A call holds that many questions |
| A whole number above 4       | Read as four                     |

The ceiling is the prompt tool's own: it refuses a call of more than four questions, so a larger
value could not be honored.

## The Pending Count

The `workflow/pending-decisions` rule governs how many decisions are waiting on the developer, which
the store keeps in one small file per session,
`.store/.data.local/statusline/decisions/<session id>.json`, holding the number that block the
session and the number that can wait. The rule binds every session, whether or not the skill has
been invoked, and the skill keeps the file current through the flow: when it writes the list, when
an item is answered or held, and with zeros when the flow closes with nothing left. The
[statusline plugin](../plugins/statusline/index.md) reads the file to draw the decisions indicator
on the status line's last row.
