import type { SkillUpstream } from './types.mts';
import type { Lazy } from '../base/index.mts';
import type { z } from 'zod';

import { JsonFileModel } from '../base/index.mts';

import { SkillMetadataSchema } from './schemas.mts';

type SkillMetadataData = z.output<typeof SkillMetadataSchema>;

/**
 * Reads a vendored skill's `metadata.json`, which pins the skill's upstream.
 *
 * The file is required: a skill without one is not vendored, so reading it reports the absence.
 */
export class SkillMetadataFile extends JsonFileModel<SkillMetadataData> {
  public static readonly absent = null;
  public static readonly schema = SkillMetadataSchema;

  public constructor(path: string, raw: Lazy<SkillMetadataData> | SkillMetadataData) {
    super(path, raw);
  }

  public get upstream(): SkillUpstream {
    return this.raw.upstream;
  }
}
