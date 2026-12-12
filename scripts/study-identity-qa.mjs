import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,readFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resourceOrder,legacyResourceId,newResourceId } from '../public/admin/resources/study-identity.js';
import { materializeStudyAliases } from './lib/study-aliases.mjs';
const id=await legacyResourceId('原目录/原名.pdf');
const original=[{path:'原目录/原名.pdf',id}];
const moved=[{path:'新目录/新名.pdf',id}];
const order=resourceOrder(['新目录'],moved,original);
assert.equal(order.ids[moved[0].path],id);
assert.equal(order.aliases[original[0].path],id);
assert.deepEqual(resourceOrder([],[],moved,order).aliases,{});
assert.throws(()=>resourceOrder([], [...moved,{path:original[0].path,id:newResourceId()}],original,order));
const output=await mkdtemp(join(tmpdir(),'fluxian-alias-'));
try{
  await mkdir(join(output,'study-materials','新目录'),{recursive:true});
  const bytes=Buffer.from('%PDF-1.4\nfixture');
  await writeFile(join(output,'study-materials',moved[0].path),bytes);
  await materializeStudyAliases(output,order);
  assert.deepEqual(await readFile(join(output,'study-materials',original[0].path)),bytes);
}finally{await rm(output,{recursive:true,force:true});}
console.log('Resource identity, alias retention, deletion and collision checks passed.');
