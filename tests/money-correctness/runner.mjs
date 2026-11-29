import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
const root=process.cwd();const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mbm-money-'));
const env={PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp,TEMP:tmp,TMP:tmp,TZ:process.env.TZ||'Asia/Kolkata',NODE_OPTIONS:'--require=./tests/money-correctness/network-deny.cjs',DATABASE_URL:`file:${tmp}/fixture.db`,MBM_TEST_ROOT:tmp};
function run(p,args,print=false){const r=spawnSync(process.execPath,[path.resolve(p),...args],{cwd:root,env,encoding:'utf8'});if(print||r.status!==0){console.log(r.stdout);console.error(r.stderr);}if(r.status!==0)throw Error(`Failed ${p}: ${r.status}`);return r.stdout;}
if(process.env.MBM_REQUIRE_NETNS==='1'&&(!fs.existsSync('/proc/net/route')||fs.readFileSync('/proc/net/route','utf8').trim().split('\n').length>1))throw Error('Network namespace required');
try{const ddl=run('node_modules/prisma/build/index.js',['migrate','diff','--from-empty','--to-schema-datamodel','prisma/schema.prisma','--script']);fs.writeFileSync(`${tmp}/fixture.sql`,ddl);
run('node_modules/prisma/build/index.js',['db','execute','--file',`${tmp}/fixture.sql`,'--url',`file:${tmp}/fixture.db`]);
console.log('Fresh fixtures:',tmp,'TZ',env.TZ);run('node_modules/vitest/vitest.mjs',['run','--config',process.env.TEST_CONFIG||'tests/money-correctness/vitest.config.ts'],true);
}finally{try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}
