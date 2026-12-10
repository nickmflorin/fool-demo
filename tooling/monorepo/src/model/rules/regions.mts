import type { RuleTreeKey } from './trees.mts';

import { RegionAgent, RegionAgents } from '../../config/rules.mts';

const RegionOpen = /^<!--\s*only:\s*([a-z][a-z0-9-]*)\s*-->$/;

const RegionClose = /^<!--\s*\/only\s*-->$/;

/**
 * Narrows a name read out of a region opener to one of the {@link RegionAgents}.
 */
export const isRegionAgent = (value: string): value is RegionAgent =>
  Object.values(RegionAgent).some(agent => agent === value);

/**
 * Defines one agent-only region in a rule body.
 */
export interface Region {
  /**
   * The agent the region's opener names, which may be one {@link RegionAgents} does not know.
   */
  readonly agent: string;
  /**
   * The 1-indexed body line the opener sits on.
   */
  readonly line: number;
  /**
   * The rule tree the region's agent reads, or null for an agent {@link RegionAgents} does not
   * name.
   */
  readonly tree: null | RuleTreeKey;
}

/**
 * Defines a rule body split into the text every tree shares and its agent-only regions.
 */
export interface RegionSplit {
  /**
   * The defects that leave the split ambiguous, empty where it is clean.
   */
  readonly malformed: string[];
  /**
   * The regions, in body order.
   */
  readonly regions: Region[];
  /**
   * The body with every region removed, runs of blank lines collapsed to one.
   */
  readonly shared: string;
}

/**
 * Splits a rule body into the text every tree shares and the agent-only regions inside it.
 *
 * A removed region leaves the blank lines that surrounded it, so runs of blank lines collapse to
 * one (the mirror is written without the region and Prettier keeps it at one blank line).
 *
 * A body whose split is malformed (an opener inside an open region, a closer with no region open, a
 * region never closed, an agent {@link RegionAgents} does not name) is not compared at all, because
 * a partial split would report a divergence that is really a marker defect.
 */
export const splitRegions = (body: string): RegionSplit => {
  const shared: string[] = [];
  const regions: Region[] = [];
  const malformed: string[] = [];
  let open: null | Region = null;

  for (const [index, text] of body.split('\n').entries()) {
    const line = index + 1;
    const opener = RegionOpen.exec(text);
    if (opener) {
      const agent = opener[1];
      if (open !== null) {
        malformed.push(`line ${line} opens a region inside the one opened at line ${open.line}`);
      } else if (!isRegionAgent(agent)) {
        malformed.push(
          `line ${line} opens a region for "${agent}", which is not an agent — the agents are ` +
            `${Object.values(RegionAgent).join(', ')}`,
        );
      }
      open = { agent, line, tree: isRegionAgent(agent) ? RegionAgents[agent] : null };
      regions.push(open);
      continue;
    }
    if (RegionClose.test(text)) {
      if (open === null) {
        malformed.push(`line ${line} closes a region that was never opened`);
      }
      open = null;
      continue;
    }
    if (open === null) {
      shared.push(text);
    }
  }

  if (open !== null) {
    malformed.push(`the region opened at line ${open.line} is never closed`);
  }
  return {
    malformed,
    regions,
    shared: shared
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  };
};
