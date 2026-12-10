# Deepening

This page describes how to deepen a cluster of shallow modules safely, given its dependencies. It
assumes the vocabulary in [SKILL.md](SKILL.md): **module**, **interface**, **seam** and **adapter**.

## Dependency categories

When assessing a candidate for deepening, classify its dependencies. The category determines how the
deepened module is tested across its seam.

### 1. In-process

An in-process dependency is pure computation or in-memory state, with no I/O. It is always
deepenable: merge the modules and test through the new interface directly. It needs no adapter.

### 2. Local-substitutable

A local-substitutable dependency has a local test stand-in (PGLite for Postgres, an in-memory
filesystem). It is deepenable if the stand-in exists. The deepened module is tested with the
stand-in running in the test suite. The seam is internal, with no port at the module's external
interface.

### 3. Remote but owned (Ports & Adapters)

A remote but owned dependency is one of your own services across a network boundary (microservices,
internal APIs). Define a **port** (interface) at the seam. The deep module owns the logic; the
transport is injected as an **adapter**. Tests use an in-memory adapter. Production uses an
HTTP/gRPC/queue adapter.

Recommendation shape: _"Define a port at the seam, implement an HTTP adapter for production and an
in-memory adapter for testing, so the logic sits in one deep module even though it's deployed across
a network."_

### 4. True external (Mock)

A true external dependency is a third-party service (Stripe, Twilio, etc.) you don't control. The
deepened module takes the external dependency as an injected port, and tests provide a mock adapter.

## Seam discipline

- **One adapter means a hypothetical seam. Two adapters means a real one.** Don't introduce a port
  unless at least two adapters are justified (typically production + test). A single-adapter seam is
  just indirection.
- **Internal seams vs external seams.** A deep module can have internal seams (private to its
  implementation, used by its own tests) as well as the external seam at its interface. Don't expose
  internal seams through the interface just because tests use them.

## Testing strategy: replace, don't layer

- Old unit tests on shallow modules become waste once tests at the deepened module's interface
  exist; delete them.
- Write new tests at the deepened module's interface. The **interface is the test surface**.
- Tests assert on observable outcomes through the interface, not internal state.
- Tests should survive internal refactors: they describe behaviour, not implementation. If a test
  has to change when the implementation changes, it's testing past the interface.
