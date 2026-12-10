import { Pantry } from '@larder/pantry';

import { SeedItems } from './seed.mts';
import { createServer } from './server.mts';

const DefaultPort = 4310;

createServer(new Pantry(SeedItems)).listen(Number(process.env.PORT ?? DefaultPort));
