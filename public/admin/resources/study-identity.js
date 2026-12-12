// Identity follows the logical resource, not its current file name or bytes.
export const validResourceId = id => typeof id === 'string' && /^study-[a-f0-9]{16}$/.test(id);
export const newResourceId = () => 'study-' + crypto.randomUUID().replaceAll('-','').slice(0,16);
export async function legacyResourceId(path) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(path));
  return 'study-'+Array.from(new Uint8Array(bytes).slice(0,8),b=>b.toString(16).padStart(2,'0')).join('');
}
export function resourceOrder(folders,files,before=[],previous={}) {
  const ids=Object.fromEntries(files.map(f=>[f.path,f.id]));
  const active=new Set(Object.values(ids));
  if(active.size!==files.length||[...active].some(id=>!validResourceId(id)))throw Error('资料标识重复或无效。');
  const aliases=new Map(Object.entries(previous.aliases||{}).filter(([,id])=>active.has(id)));
  for(const f of before)if(active.has(f.id)&&ids[f.path]!==f.id)aliases.set(f.path,f.id);
  for(const [path,id] of aliases) {
    if(Object.hasOwn(ids,path)){
      if(ids[path]!==id)throw Error('该路径是其他资料的历史下载地址，请使用不同名称：'+path);
      aliases.delete(path);
    }
  }
  return {folders,files:files.map(f=>f.path),ids,aliases:Object.fromEntries([...aliases].sort(([a],[b])=>a.localeCompare(b)))};
}
