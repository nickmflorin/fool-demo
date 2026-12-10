import { resolve } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';

import { SweepLedger } from '../../ledger/index.mts';

const out = process.argv.at(2);
if (out === undefined) {
  throw new TypeError('Expected the sweep directory, the one --out named, as the only argument.');
}
const ledger = new SweepLedger(resolve(out));
stdout.write(`${ledger.merge()} ledger line(s) added to ${ledger.path}`);
