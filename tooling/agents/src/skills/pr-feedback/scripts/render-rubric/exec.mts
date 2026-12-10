import { stdout } from '@larder/node-lib/output/stdout';
import { syncGeneratedPage } from '@tooling/docs/regions';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { feedbackRubricMarkdown, Repository } from '@tooling/monorepo/model';

const outcome = await syncGeneratedPage({
  check: process.argv.includes('--check'),
  page: GeneratedPageId.FeedbackRubric,
  rendered: feedbackRubricMarkdown(),
  repository: Repository.current(),
  source: 'the review vocabularies',
});
stdout.log(outcome.message);
process.exitCode = outcome.code;
