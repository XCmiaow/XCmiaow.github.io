import { readFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { resolve, dirname, relative, sep, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const supported=/\.(pdf|docx|pptx|xlsx|txt|md|zip|png|jpe?g)$/i;
const safePath=p=>typeof p==='string'&&supported.test(p)&&p.split('/').every(n=>n&&!n.startsWith('.')&&!/[\\:*?"<>|\x00-\x1f]/.test(n)&&!/[. ]$/.test(n));
const checked=(root,path)=>{
  if(!safePath(path))throw Error('Invalid resource alias: '+path);
  const dest=resolve(root,path),rel=relative(root,dest);
  if(isAbsolute(rel)||rel.startsWith('..'+sep)||rel==='..')throw Error('Alias escapes resource root');
  return dest;
};
export async function materializeStudyAliases(output,order){
  const root=resolve(output,'study-materials'), ids=order.ids||{}, aliases=order.aliases||{};
  const targets=new Map();
  for(const [path,id] of Object.entries(ids)){
    if(!/^study-[a-f0-9]{16}$/.test(id)||targets.has(id))throw Error('Duplicate or invalid resource ID');
    checked(root,path);targets.set(id,path);
  }
  for(const [old,id] of Object.entries(aliases)){
    const current=targets.get(id);
    if(!current)throw Error('Alias refers to removed resource: '+old);
    const from=checked(root,current),to=checked(root,old);
    if(from===to)continue;
    if(Object.hasOwn(ids,old))throw Error('Alias collides with current resource: '+old);
    try{await stat(to);throw Error('Alias target already exists: '+old);}catch(e){if(e.code!=='ENOENT')throw e;}
    await mkdir(dirname(to),{recursive:true});
    await copyFile(from,to);
  }
}
export const studyAliasIntegration=()=>({
  name:'fluxian-study-aliases',
  hooks:{'astro:build:done':async({dir})=>{
    const order=JSON.parse(await readFile('study-order.json','utf8'));
    await materializeStudyAliases(fileURLToPath(dir),order);
  }},
});
