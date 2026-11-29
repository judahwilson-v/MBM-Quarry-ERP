import {defineConfig} from 'vitest/config';
import path from 'node:path';
export default defineConfig({
 test:{include:['tests/inventory/*.test.ts'],globals:true,environment:'node',testTimeout:30000},
 resolve:{alias:{'@':path.resolve(import.meta.dirname,'../../src')}},
});
