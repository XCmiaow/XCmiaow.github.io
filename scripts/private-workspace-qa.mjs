import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createPrivateWorkspace } from './lib/private-workspace.mjs';
const base=await mkdtemp(join(tmpdir(),'fluxian-private-qa-'));
try {
  const repository=join(base,'repo'), directory=join(base,'workspace');
  await mkdir(repository);
  const workspace=createPrivateWorkspace({directory,repository});
  assert.deepEqual(await workspace.list(),[]);
  const content=Buffer.from('private fixture, never publish').toString('base64');
  const first=await workspace.add({name:'fixture.md',kind:'writing',content});
  assert.equal(first.duplicate,false);
  const second=await workspace.add({name:'duplicate.md',kind:'photo',content});
  assert.equal(second.duplicate,true);
  assert.equal(first.item.id,second.item.id);
  assert.equal((await workspace.list()).length,1);
  assert.equal((await readFile(join(directory,'Inbox',first.item.id))).toString('base64'),content);
  assert.deepEqual(await workspace.read({id:first.item.id}),{name:'fixture.md',content});
  await assert.rejects(workspace.read({id:'../../etc/passwd'}));
  await workspace.update({id:first.item.id,kind:'travel',state:'draft'});
  assert.equal((await workspace.list())[0].state,'draft');
  await assert.rejects(workspace.add({name:'../escape.txt',kind:'writing',content}));
  await assert.rejects(workspace.update({id:first.item.id,kind:'travel',state:'published'}));
  await assert.rejects(createPrivateWorkspace({repository,directory:join(repository,'private')}).list());
  console.log('Private workspace isolation, hash deduplication, lifecycle and traversal checks passed.');
} finally {await rm(base,{recursive:true,force:true});}
