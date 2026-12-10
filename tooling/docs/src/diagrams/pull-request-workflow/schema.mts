import { z } from 'zod';
import { WorkflowOwnerKind } from '@tooling/monorepo/config/documentation/diagrams/workflow-drawing';

import { BuildState, RankDirection } from '../../diagram-engine/index.mts';

import { FlowWebAudit } from './checks.mts';
import { Decider, FlowCluster, FlowEdgeStyle, FlowNodeKind, WriteRoute } from './constants.mts';
import { FlowWebResolution } from './resolution.mts';

const BuildShape = {
  extends: z.literal(true).optional(),
  state: z.nativeEnum(BuildState).optional(),
};

/**
 * Defines the flow web's title and date, as the source file stores them, a date YAML parsed
 * as a date read back as its `YYYY-MM-DD` form.
 */
export const FlowWebMetaSchema = z
  .object({
    date: z.union([z.string(), z.date().transform(date => date.toISOString().slice(0, 10))]),
    title: z.string(),
  })
  .strict()
  .readonly();

/**
 * Defines a cluster of flows, as the source file stores it.
 */
export const FlowClusterSchema = z
  .object({ id: z.nativeEnum(FlowCluster), label: z.string() })
  .readonly();

/**
 * Defines a view and the flows it draws, as the source file stores it.
 */
export const FlowViewSchema = z
  .object({
    cluster: z.nativeEnum(FlowCluster),
    flows: z.array(z.string()).readonly(),
    id: z.string().min(1),
    label: z.string(),
    rankdir: z.nativeEnum(RankDirection).optional(),
  })
  .strict()
  .readonly();

/**
 * Defines one flow, as the source file stores it.
 */
export const FlowSchema = z
  .object({
    ...BuildShape,
    cluster: z.nativeEnum(FlowCluster),
    id: z.string().min(1),
    label: z.string(),
    owner: z.string(),
  })
  .strict()
  .readonly();

const FlowNodeBaseSchema = z
  .object({
    ...BuildShape,
    id: z.string().min(1),
    label: z.string(),
    loose: z.boolean().optional(),
    owner: z.string().optional(),
  })
  .strict();

const FlowMemberSchema = FlowNodeBaseSchema.extend({ flow: z.string() });

/**
 * Defines one node, as the source file stores it, with the fields its kind requires: a decision
 * names who decides and a write names its route.
 */
export const FlowNodeSchema = z.discriminatedUnion('kind', [
  FlowNodeBaseSchema.extend({
    cluster: z.nativeEnum(FlowCluster),
    kind: z.literal(FlowNodeKind.Entry),
  }),
  FlowMemberSchema.extend({
    by: z.nativeEnum(Decider, { required_error: 'a decision names who decides' }),
    kind: z.literal(FlowNodeKind.Decision),
  }),
  FlowMemberSchema.extend({
    kind: z.literal(FlowNodeKind.Write),
    via: z.nativeEnum(WriteRoute, { required_error: 'a write names its route' }),
  }),
  FlowMemberSchema.extend({
    continues: z.literal(true).optional(),
    kind: z.literal(FlowNodeKind.Leaf),
  }),
  FlowMemberSchema.extend({ kind: z.literal(FlowNodeKind.Agent) }),
  FlowMemberSchema.extend({ kind: z.literal(FlowNodeKind.Ask) }),
  FlowMemberSchema.extend({ kind: z.literal(FlowNodeKind.Event) }),
  FlowMemberSchema.extend({ kind: z.literal(FlowNodeKind.Step) }),
]);

/**
 * Defines one edge, as the source file stores it: a tuple of its origin, its target, an optional
 * label and an optional kind, read back as an edge of the flow kind where the kind is absent.
 */
export const FlowEdgeSchema = z.union([
  z
    .tuple([z.string(), z.string()])
    .transform(([from, to]) => ({ from, kind: FlowEdgeStyle.Flow, label: '', to })),
  z
    .tuple([z.string(), z.string(), z.string()])
    .transform(([from, to, label]) => ({ from, kind: FlowEdgeStyle.Flow, label, to })),
  z
    .tuple([z.string(), z.string(), z.string(), z.nativeEnum(FlowEdgeStyle)])
    .transform(([from, to, label, kind]) => ({ from, kind, label, to })),
]);

/**
 * Defines the whole flow web source file, before its cross-references are checked.
 */
export const FlowWebShapeSchema = z
  .object({
    clusters: z.array(FlowClusterSchema).readonly(),
    edges: z.array(FlowEdgeSchema).readonly(),
    flows: z.array(FlowSchema).readonly(),
    meta: FlowWebMetaSchema,
    nodes: z.array(FlowNodeSchema).readonly(),
    owners: z.record(z.string(), z.nativeEnum(WorkflowOwnerKind)).readonly(),
    views: z.array(FlowViewSchema).readonly(),
  })
  .strict()
  .readonly();

/**
 * Defines the flow web source file, refused with every problem {@link FlowWebAudit} finds, and
 * read back resolved where it has none.
 */
export const FlowWebSchema = FlowWebShapeSchema.transform((shape, context) => {
  const { problems } = FlowWebAudit.of(shape);
  problems.forEach(message => {
    context.addIssue({ code: z.ZodIssueCode.custom, message });
  });
  return problems.length === 0 ? FlowWebResolution.of(shape) : z.NEVER;
});
