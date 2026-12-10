# Integration Reach Module

This page describes the module the integration reach check reads, its two halves, and the script
that consumes it.

## What the Module Holds

`vitest/integration-inputs.mts` holds what an integration suite's Vitest config says about itself,
so that a tool can tell which changes the suite depends on. The `integration:affected` script in
`@tooling/agents`, which CI's `integration` job runs so that a suite no change reaches never runs,
is its one consumer.

The module takes `zod`, like the coverage report, to validate the config it imports. It has two
halves, one that a config calls and one that a tool calls:

1. **Integration Inputs**: declares the files a suite depends on beyond what it imports
2. **Integration Suite Reading**: reads a config back as the suite it describes

## Integration Inputs

`integrationInputs(inputs, configUrl)` builds the `IntegrationInputs` named export of an integration
config. A suite depends on more than its specs' import closure: a fixture a spec reads by path, or a
seed file no import reaches. The config lists them relative to itself, and the function resolves
them against the config's URL and puts the config first, so a change to the config reaches the suite
whatever else is listed. The function throws, naming the config and every missing input, when a
listed file does not exist.

The config declares them like this:

```typescript
// vitest.integration.config.mts
export const IntegrationInputs = integrationInputs(
  ['./fixtures/seed.sql', '../../docker/compose.yml'],
  import.meta.url,
);
```

## Integration Suite Reading

`readIntegrationSuite(configPath)` imports a config and returns the suite's `include` and `exclude`
patterns and its `inputs`. The `IntegrationInputs` export supplies the inputs, and the config alone
stands in where it has none. The suite's setup files are added to them, resolved against the config,
because Vitest loads them by path and no import closure ever contains one.
