import type { WorkflowClaims, WorkflowStep } from '@tooling/monorepo/model';
import { Lazy } from '@tooling/monorepo/model/base';

import type {
  DeclaredBuild,
  FlowClusterShape,
  FlowNodeShape,
  FlowShape,
  FlowViewShape,
  FlowWebMeta,
  FlowWebShape,
  IFlowWebResolution,
  ResolvedEdge,
  ResolvedFlow,
  ResolvedNode,
} from './types.mts';

import { BuildState } from '../../diagram-engine/index.mts';

import { DrawnNodeKinds } from './constants.mts';

/**
 * Resolves every cross-reference of an audited flow web source, the values each node inherits from
 * its home flow whether or not its source is audited, and the claims the web makes about what is
 * built.
 */
export class FlowWebResolution implements IFlowWebResolution {
  public get claims(): WorkflowClaims {
    return this.#claims.value;
  }

  public get clusters(): readonly FlowClusterShape[] {
    return this.#shape.clusters;
  }

  public get edges(): ResolvedEdge[] {
    return this.#edges.value;
  }

  public get flows(): ResolvedFlow[] {
    return this.#flows.value;
  }

  public get meta(): FlowWebMeta {
    return this.#shape.meta;
  }

  public get nodes(): ResolvedNode[] {
    return this.#nodes.value;
  }

  public get views(): readonly FlowViewShape[] {
    return this.#shape.views;
  }

  readonly #shape: FlowWebShape;
  readonly #claims = new Lazy(
    (): WorkflowClaims => ({
      owners: this.#shape.owners,
      steps: this.nodes.map(node => FlowWebResolution.stepOf(node)),
    }),
  );
  readonly #nodeById = new Lazy(() => new Map(this.nodes.map(node => [node.node.id, node])));
  readonly #edges = new Lazy(() =>
    this.#shape.edges.map(
      (edge): ResolvedEdge => ({
        ...edge,
        from: FlowWebResolution.declared(this.#nodeById.value, edge.from),
        to: FlowWebResolution.declared(this.#nodeById.value, edge.to),
      }),
    ),
  );
  readonly #firstEdgeFrom = new Lazy(
    () => new Map(this.#shape.edges.toReversed().map(edge => [edge.from, edge] as const)),
  );
  readonly #flowById = new Lazy(() => new Map(this.flows.map(flow => [flow.id, flow])));
  readonly #flows = new Lazy(() => {
    const viewOfFlow = new Map(
      this.#shape.views.flatMap(view => view.flows.map(flowId => [flowId, view] as const)),
    );
    return this.#shape.flows.map(
      (flow): ResolvedFlow => ({
        ...flow,
        state: FlowWebResolution.declaredBuildOf(flow).state,
        view: FlowWebResolution.declared(viewOfFlow, flow.id),
      }),
    );
  });
  readonly #flowShapeById = new Lazy(() => new Map(this.#shape.flows.map(flow => [flow.id, flow])));
  readonly #nodes = new Lazy(() => this.#shape.nodes.map(node => this.resolvedNode(node)));
  readonly #shapeById = new Lazy(() => new Map(this.#shape.nodes.map(node => [node.id, node])));

  private constructor(shape: FlowWebShape) {
    this.#shape = shape;
  }

  public static declared<T>(lookup: ReadonlyMap<string, T>, id: string): T {
    const found = lookup.get(id);
    if (found === undefined) {
      throw new Error(`The validated flow web names ${id}, which it does not declare.`);
    }
    return found;
  }

  public static of(shape: FlowWebShape): FlowWebResolution {
    return new FlowWebResolution(shape);
  }

  private static declaredBuildOf({
    extends: extendsOwner,
    state = BuildState.Built,
  }: Pick<FlowShape, 'extends' | 'state'>): DeclaredBuild {
    return { extendsOwner: extendsOwner ?? false, state };
  }

  private static stepOf({ extendsOwner, node, owner, state }: ResolvedNode): WorkflowStep {
    switch (state) {
      case BuildState.Built:
        return { extendsOwner, id: node.id, isBuilt: true, owner };
      case BuildState.Planned:
        return { extendsOwner, id: node.id, isBuilt: false, owner };
    }
  }

  private entryFlowOf(entryId: string): FlowShape | undefined {
    const firstEdge = this.#firstEdgeFrom.value.get(entryId);
    const target = firstEdge === undefined ? undefined : this.#shapeById.value.get(firstEdge.to);
    return target !== undefined && 'flow' in target
      ? this.#flowShapeById.value.get(target.flow)
      : undefined;
  }

  private homeFlowOf(node: FlowNodeShape): ResolvedFlow {
    const homeId = this.homeIdOf(node);
    if (homeId === undefined) {
      throw new Error(`The validated flow web has no flow for the entry ${node.id}.`);
    }
    return FlowWebResolution.declared(this.#flowById.value, homeId);
  }

  private homeIdOf(node: FlowNodeShape): string | undefined {
    if ('flow' in node) {
      return node.flow;
    }
    const entered = this.entryFlowOf(node.id);
    return entered?.cluster === node.cluster
      ? entered.id
      : this.#shape.flows.find(flow => flow.cluster === node.cluster)?.id;
  }

  private resolvedNode(node: FlowNodeShape): ResolvedNode {
    const flow = this.homeFlowOf(node);
    return {
      ...FlowWebResolution.declaredBuildOf(node.state === undefined ? flow : node),
      flow,
      loose: DrawnNodeKinds[node.kind].alwaysLoose || node.loose === true,
      node,
      owner: node.owner ?? flow.owner,
    };
  }
}
