import { load } from 'js-yaml';
import type { Result } from '@tooling/lib/errors';
import { InvalidFileError, UnreadableFileError } from '@tooling/lib/errors';
import type { FlowRegionSubjects, GeneratedFile, IFlowRegions } from '@tooling/monorepo/model';
import { GeneratedFiles } from '@tooling/monorepo/model';
import { Lazy } from '@tooling/monorepo/model/base';

import type { FlowDocument, FlowWebView, IFlowWebResolution } from './types.mts';
import type { z } from 'zod';

import { GeneratedDiagram, Theme } from '../../diagram-engine/index.mts';

import { ClusterMaps } from './cluster-maps.mts';
import { SourceName } from './constants.mts';
import { FlowLegend } from './flow-legend.mts';
import { FlowRegionBodies } from './flow-region-bodies.mts';
import { LeanFlows } from './lean-flows.mts';
import { FlowViewRenderer } from './render.mts';
import { FlowWebSchema } from './schema.mts';
import { FlowWebViews } from './views.mts';

/**
 * Owns the pull request and issue flow web read from its source, and what is generated from it: the
 * SVG diagrams, the ids a page region may claim and the Mermaid bodies of the regions pages do
 * claim.
 */
export class FlowWeb extends GeneratedDiagram {
  public readonly command = 'docs:diagram:flows';
  public readonly source = SourceName;

  public get documents(): readonly FlowDocument[] {
    return this.#documents.value;
  }

  public get files(): GeneratedFiles {
    return this.#files.value;
  }

  public get resolution(): IFlowWebResolution {
    return this.#web;
  }

  public get subjects(): FlowRegionSubjects {
    return this.#subjects.value;
  }

  public get views(): readonly FlowWebView[] {
    return this.#views.value;
  }

  readonly #web: IFlowWebResolution;
  readonly #clusterMaps = new Lazy(() => ClusterMaps.of(this.#web));
  readonly #documents = new Lazy(() => {
    const renderer = FlowViewRenderer.of(Theme.overview);
    return this.views.map(
      (view): FlowDocument => ({ file: view.file, path: view.path, svg: renderer.render(view) }),
    );
  });
  readonly #files = new Lazy(() =>
    GeneratedFiles.of(
      this.documents.map(
        (document): GeneratedFile => ({
          content: document.svg,
          path: document.path,
        }),
      ),
    ),
  );
  readonly #leanFlows = new Lazy(() => LeanFlows.of(this.#web));
  readonly #subjects = new Lazy(
    (): FlowRegionSubjects => ({
      clusterIds: this.#web.clusters.map(cluster => cluster.id),
      flowIds: this.#web.flows.map(flow => flow.id),
    }),
  );
  readonly #views = new Lazy(() => FlowWebViews.of(this.#web, Theme.overview).all);

  private constructor(web: IFlowWebResolution) {
    super();
    this.#web = web;
  }

  /**
   * Builds the flow web from its parsed source, or the error naming every issue the schema found.
   */
  public static of(raw: unknown): Result<FlowWeb, InvalidFileError> {
    const parsed = FlowWebSchema.safeParse(raw);
    return parsed.success
      ? { data: new FlowWeb(parsed.data) }
      : {
          error: new InvalidFileError({
            fileName: SourceName,
            issues: parsed.error.issues.map(issue => FlowWeb.issueLineOf(issue)),
            path: null,
          }),
        };
  }

  /**
   * Builds the flow web from its source's YAML text, or the error saying why the text is not YAML
   * or not a valid source.
   */
  public static read(text: string): Result<FlowWeb, InvalidFileError | UnreadableFileError> {
    const loaded = FlowWeb.loaded(text);
    return loaded.error === undefined ? FlowWeb.of(loaded.data) : loaded;
  }

  private static issueLineOf(issue: z.ZodIssue): string {
    return issue.path.length === 0 ? issue.message : `${issue.path.join('.')}: ${issue.message}`;
  }

  private static loaded(text: string): Result<unknown, UnreadableFileError> {
    try {
      return { data: load(text) };
    } catch (error) {
      return {
        error: new UnreadableFileError({ cause: error, fileName: SourceName, path: null }),
      };
    }
  }

  public regionBodies(regions: IFlowRegions): FlowRegionBodies {
    return FlowRegionBodies.of({
      clusters: this.#clusterMaps.value,
      flows: this.#leanFlows.value,
      legend: FlowLegend.of(),
      regions,
      theme: Theme.overview,
    });
  }
}
