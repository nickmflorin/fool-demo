# Command-Line Tools

A cli is a command-line tool someone runs on demand, which is neither deployed nor a test suite.
This module sets what an app of that sub-type carries.

## Sections

1. [Command-Line Tools](./contract.md): Why a command-line tool is a sub-type of its own rather than
   a harness, and why it roots at `src/`, builds nothing and imports no app

## Content

Every page in this module binds the cli sub-type alone, in the module shape [apps/](../index.md)
states for each sub-type.

### What Belongs Here

This module sets what a cli carries beyond what every app does.

### What Does Not

A requirement that holds for a second sub-type as well belongs one level up, in
[apps/](../index.md).
