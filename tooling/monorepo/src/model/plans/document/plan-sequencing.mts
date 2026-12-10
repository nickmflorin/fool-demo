import { posix } from 'node:path';

import type { Plan } from './plan.mts';
import type {
  PlanRoadmapRow,
  PlanSequencedPhase,
  PlanSequencingConflict,
  PlanTablePhase,
  PlanTableRow,
} from './types.mts';

import {
  PlanPart,
  PlanParts,
  PlanSequencingConflictKind,
  PlanSequencingConflictKinds,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import {
  CommentOnlyCell,
  IssueHeader,
  IssueReference,
  MarkdownLinkTarget,
  PhaseIndexPage,
  RoadmapPhaseHeader,
  SequencingNode,
  StatusHeader,
} from './constants.mts';

/**
 * Reports where a plan's phase table, its roadmap and its sequencing diagram disagree on the phases
 * they name and the issues those phases land as.
 *
 * A diagram node names its phase by number, with or without the word `Phase` before it and with any
 * words after it. A roadmap row that names no issue and whose phase cell holds only an HTML comment
 * is left out of the comparison.
 */
export class PlanSequencing {
  readonly #conflicts = new Lazy((): readonly PlanSequencingConflict[] => [
    ...this.#diagramConflicts(),
    ...this.#roadmapConflicts(),
  ]);
  readonly #plan: Plan;
  readonly #diagramPhases = new Lazy((): readonly PlanSequencedPhase[] => {
    const nodes = (this.#plan.page(PhaseIndexPage)?.fencedLines ?? []).flatMap(({ line, text }) =>
      [...text.matchAll(SequencingNode)].map(match => {
        const issue = match.at(2);
        return {
          issue: issue === undefined ? null : Number(issue),
          line,
          phase: match[1],
        };
      }),
    );
    return nodes.filter(
      (node, index) => nodes.findIndex(other => other.phase === node.phase) === index,
    );
  });
  readonly #roadmapRows = new Lazy((): null | readonly PlanRoadmapRow[] => {
    const roadmap = this.#plan.page(PlanParts[PlanPart.Roadmap].file);
    if (roadmap === null) {
      return null;
    }
    return roadmap.tables.flatMap(({ header, rows }) => {
      const issueColumn = header.indexOf(IssueHeader);
      const phaseColumn = header.indexOf(RoadmapPhaseHeader);
      if (issueColumn === -1 || phaseColumn === -1) {
        return [];
      }
      return rows.flatMap((row): readonly PlanRoadmapRow[] => {
        const phaseCell = row.cells.at(phaseColumn) ?? '';
        const issue = PlanSequencing.#issueIn(row, issueColumn);
        if (issue === null && CommentOnlyCell.test(phaseCell)) {
          return [];
        }
        const target = [...phaseCell.matchAll(MarkdownLinkTarget)].at(0)?.at(1);
        return [
          {
            issue,
            line: row.line,
            pagePath:
              target === undefined
                ? null
                : posix.normalize(
                    posix.join(posix.dirname(PlanParts[PlanPart.Roadmap].file), target),
                  ),
            phaseCell,
          },
        ];
      });
    });
  });
  readonly #tablePhases = new Lazy((): readonly PlanTablePhase[] => {
    const tables = this.#plan.page(PhaseIndexPage)?.tables ?? [];
    const issueByLine = new Map(
      tables.flatMap(({ header, rows }) => {
        const issueColumn = header.indexOf(IssueHeader);
        return issueColumn === -1 || !header.includes(StatusHeader)
          ? []
          : rows.map(row => [row.line, PlanSequencing.#issueIn(row, issueColumn)] as const);
      }),
    );
    return this.#plan.phaseRows.map(row => ({
      issue: issueByLine.get(row.line) ?? null,
      line: row.line,
      pagePath: row.pagePath,
      phase: row.phaseId,
    }));
  });

  private constructor(plan: Plan) {
    this.#plan = plan;
  }

  public get conflicts(): readonly PlanSequencingConflict[] {
    return this.#conflicts.value;
  }

  public get lines(): readonly string[] {
    return this.#conflicts.value.map(({ kind, line, page, phase }) =>
      [
        `${this.#plan.path}/${page}:${String(line)}`,
        `phase ${phase}`,
        PlanSequencingConflictKinds[kind].description,
      ].join(': '),
    );
  }

  static #issueIn({ cells }: PlanTableRow, column: number): null | number {
    const number = [...(cells.at(column) ?? '').matchAll(IssueReference)].at(0)?.at(1);
    return number === undefined ? null : Number(number);
  }

  #diagramConflicts(): readonly PlanSequencingConflict[] {
    const diagram = new Map(this.#diagramPhases.value.map(node => [node.phase, node]));
    const tablePhases = new Set(this.#tablePhases.value.map(row => row.phase));
    return [
      ...this.#tablePhases.value.flatMap((row): readonly PlanSequencingConflict[] => {
        const node = diagram.get(row.phase);
        if (node === undefined) {
          return [
            {
              kind: PlanSequencingConflictKind.DiagramMissingPhase,
              line: row.line,
              page: PhaseIndexPage,
              phase: row.phase,
            },
          ];
        }
        return node.issue === row.issue
          ? []
          : [
              {
                kind: PlanSequencingConflictKind.DiagramIssue,
                line: node.line,
                page: PhaseIndexPage,
                phase: row.phase,
              },
            ];
      }),
      ...this.#diagramPhases.value.flatMap(node =>
        tablePhases.has(node.phase)
          ? []
          : [
              {
                kind: PlanSequencingConflictKind.DiagramUnknownPhase,
                line: node.line,
                page: PhaseIndexPage,
                phase: node.phase,
              },
            ],
      ),
    ];
  }

  #roadmapConflicts(): readonly PlanSequencingConflict[] {
    const roadmap = this.#roadmapRows.value;
    if (roadmap === null) {
      return [];
    }
    const phasesByPage = new Map(this.#tablePhases.value.map(row => [row.pagePath, row]));
    const roadmapIssues = new Set(roadmap.map(row => row.issue));
    return [
      ...roadmap.flatMap((row): readonly PlanSequencingConflict[] => {
        const phase = row.pagePath === null ? undefined : phasesByPage.get(row.pagePath);
        if (phase === undefined) {
          return [
            {
              kind: PlanSequencingConflictKind.RoadmapUnknownPhase,
              line: row.line,
              page: PlanParts[PlanPart.Roadmap].file,
              phase: row.pagePath ?? row.phaseCell,
            },
          ];
        }
        return phase.issue === row.issue
          ? []
          : [
              {
                kind: PlanSequencingConflictKind.RoadmapIssue,
                line: row.line,
                page: PlanParts[PlanPart.Roadmap].file,
                phase: phase.phase,
              },
            ];
      }),
      ...this.#tablePhases.value.flatMap(row =>
        row.issue === null || roadmapIssues.has(row.issue)
          ? []
          : [
              {
                kind: PlanSequencingConflictKind.RoadmapMissingIssue,
                line: row.line,
                page: PhaseIndexPage,
                phase: row.phase,
              },
            ],
      ),
    ];
  }

  public static of(plan: Plan): PlanSequencing {
    return new PlanSequencing(plan);
  }
}
