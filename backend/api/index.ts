import { loadConfig } from '../src/config.js';
import { createPairPortalServer } from '../src/index.js';

const instance = createPairPortalServer(loadConfig());

export default instance.server;
