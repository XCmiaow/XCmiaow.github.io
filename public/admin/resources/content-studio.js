import { readDraft, writeDraft, clearDraft, listDraftKeys } from './draft-store.js';

const $ = id => document.getElementById(id);
const portfolioPath = 'src/data/portfolio.json';
const blogPrefix = 'src/content/blog/';
const fields = {title:'标题',status:'状态',summary:'概要',problem:'核心问题',method:'方法',role:'个人贡献',result:'成果',validation:'验证',boundary:'公开范围'};
const validArticle = path => /^src\/content\/blog\/[a-z0-9][a-z0-9-]{0,79}\.md$/.test(path);
const decode = data => new TextDecoder().decode(Uint8Array.from(atob(data.content.replace(/\s/g,'')), c => c.charCodeAt(0)));
const node = (tag, text) => { const n = document.createElement(tag); if(text !== undefined)n.textContent = text; return n; };
const draftKey = path => 'studio:' + path;
export function createStudio({ api, route, receipt, canOpen }) {
  let mode = 'articles', entries = [], selected = '', original = null, value = '', saving = Promise.resolve(), busy = false, generation = 0, projectData = [], selectedProject = '', selectedLang = 'zh', conflict = false;
  const status = msg => { $('studio-status').textContent = msg; };
  const dialog = $('content-studio');
  const getRemote = async () => {
    const ref = await api(route('/git/ref/heads/main'));
    const commit = await api(route('/git/commits/' + ref.object.sha));
    const tree = await api(route('/git/trees/' + commit.tree.sha + '?recursive=1'));
    if(tree.truncated) throw Error('仓库列表不完整');
    return { head: ref.object.sha, tree: commit.tree.sha, entries: tree.tree };
  };
  function buttons() {
    $('studio-publish').disabled = busy || conflict || !selected || value === original?.text || !value.trim();
    $('studio-discard').disabled = busy || !selected;
    for(const id of ['studio-items','studio-articles','studio-projects','studio-new','close-studio']) $(id).disabled = busy;
  }
  function persist() {
    const path = selected, text = value, base = original;
    if(!path || !base)return;
    const ticket = ++generation;
    status('正在保存本机草稿…');
    saving = saving.catch(()=>{}).then(()=>text === base.text ? clearDraft(draftKey(path)) : writeDraft({baseSha:base.sha,text},draftKey(path))).then(()=>{
      if(ticket === generation)status(conflict?'远端冲突：本机草稿已保存，发布已暂停':text === base.text ? '无未发布修改' : '草稿已保存于本机');
    }).catch(()=>{if(ticket === generation)status('草稿保存失败，请勿关闭页面；复制正文留存。');});
    buttons();
  }
  function input(label, val, cb, multiline = true) {
    const wrap = node('label',label), field = node(multiline?'textarea':'input');
    field.value = val; field.addEventListener('input',()=>cb(field.value)); wrap.append(field); return wrap;
  }
  function render() {
    const host = $('studio-fields'); host.replaceChildren();
    if(!selected)return;
    if(mode === 'projects') {
      try { projectData = JSON.parse(value); if(!Array.isArray(projectData)||!projectData.length)throw Error(); }catch{status('作品集数据格式错误，停止编辑');return;}
      const picker = node('select');
      picker.setAttribute('aria-label','项目');
      for(const p of projectData){ const o = node('option',p.zh.title);o.value=p.id;picker.append(o); }
      if(!projectData.some(p=>p.id===selectedProject))selectedProject=projectData[0].id;
      picker.value=selectedProject;picker.onchange=()=>{selectedProject=picker.value;render();};
      const langs=node('select');langs.setAttribute('aria-label','内容语言');
      for(const [key,label] of [['zh','中文'],['en','English']]){const o=node('option',label);o.value=key;langs.append(o);}
      langs.value=selectedLang;langs.onchange=()=>{selectedLang=langs.value;render();};
      const controls=node('div');controls.className='tools';controls.append(picker,langs);host.append(controls);
      const record=projectData.find(p=>p.id===selectedProject);
      for(const [key,label] of Object.entries(fields))host.append(input(label,record[selectedLang][key]||'',text=>{record[selectedLang][key]=text;value=JSON.stringify(projectData,null,2)+'\n';persist();},!['title','status'].includes(key)));
    } else {
      const match=value.match(/^(---\r?\n[\s\S]*?\r?\n---\r?\n)([\s\S]*)$/);
      if(!match){status('文章缺少有效元数据，停止编辑');return;}
      let meta=match[1], body=match[2];
      const titleLine=meta.match(/^title:\s*(.+)$/m);
      const rawTitle=titleLine?.[1]||'';let title=rawTitle.replace(/^['"]|['"]$/g,'');if(rawTitle.startsWith('"')){try{title=JSON.parse(rawTitle);}catch{}}
      host.append(input('标题',title,text=>{meta=meta.replace(/^title:.*$/m,()=> 'title: '+JSON.stringify(text));value=meta+body;persist();},false));
      host.append(input('正文（Markdown）',body,text=>{body=text;value=meta+body;persist();}));
      const note=node('p','现有语言、日期、标签及其他元数据不变。正文保留 Markdown 语法。');note.className='muted';host.append(note);
    }
    buttons();
  }
  async function choose(path, fresh) {
    await saving;
    const entry=entries.find(x=>x.path===path);
    let text=fresh;
    let draft;try{draft=await readDraft(draftKey(path));}catch{status('浏览器不能读取草稿');}
    if(entry)text=decode(await api(route('/git/blobs/'+entry.sha)));
    if(typeof text!=='string'&&!draft)throw Error('内容不存在');
    selected=path;original={sha:entry?.sha||null,text:entry?text:''};value=text||'';
    conflict=false;
    if(draft){
      if(draft.baseSha!==original.sha){conflict=true;status('远端已变更。草稿仍保留；请先复制正文留存，再放弃草稿并读取远端合并。');original={sha:draft.baseSha,text:entry?text:''};}
      else status('已恢复本机草稿');
      value=draft.text;
    }else status('已读取当前版本');
    render();
  }
  async function load(next=mode) {
    if(busy)return;busy=true;buttons();
    try{await saving;const r=await getRemote();entries=r.entries;mode=next;selected='';original=null;value='';conflict=false;$('studio-create').hidden=true;
      $('studio-fields').replaceChildren();$('studio-items').replaceChildren();
      $('studio-articles').setAttribute('aria-pressed',String(mode==='articles'));$('studio-projects').setAttribute('aria-pressed',String(mode==='projects'));
      $('studio-new').hidden=mode==='projects';
      const localPaths=(await listDraftKeys().catch(()=>[])).filter(k=>typeof k==='string'&&k.startsWith('studio:')).map(k=>k.slice(7));
      const paths=mode==='projects'?[portfolioPath]:[...new Set([...entries.filter(x=>x.type==='blob'&&validArticle(x.path)).map(x=>x.path),...localPaths.filter(validArticle)])];
      for(const path of paths){const isLocal=localPaths.includes(path)&&!entries.some(e=>e.path===path);const o=node('option',path===portfolioPath?'双语项目资料':path.slice(blogPrefix.length,-3)+(isLocal?'（本机草稿）':''));o.value=path;$('studio-items').append(o);}
      if(paths.length)await choose(paths[0]);else status('暂无文章，可新建');
    }catch(e){status(e.message);}finally{busy=false;buttons();}
  }
  $('studio-articles').onclick=()=>load('articles');
  $('studio-projects').onclick=()=>load('projects');
  $('studio-items').onchange=async()=>{busy=true;buttons();try{await choose($('studio-items').value);}catch(e){status(e.message);}finally{busy=false;buttons();}};
  $('studio-new').onclick=()=>{$('studio-create').hidden=false;$('studio-slug').value='';$('studio-slug').focus();};
  $('studio-cancel-new').onclick=()=>{$('studio-create').hidden=true;};
  $('studio-create').onsubmit=async(event)=>{
    event.preventDefault();if(busy)return;
    const slug=$('studio-slug').value.trim();
    const path=blogPrefix+slug+'.md';
    if(!validArticle(path)||entries.some(e=>e.path===path)||(await readDraft(draftKey(path)).catch(()=>null))){status('网址名称无效或已存在');return;}
    const lang=$('studio-language').value==='en'?'en':'zh';$('studio-create').hidden=true;
    const date=new Date().toISOString().slice(0,10);
    const text='---\ntitle: "新文章"\ndescription: ""\ndate: '+date+'\nlang: '+lang+'\ndraft: false\n---\n\n';
    busy=true;buttons();try{const o=node('option',slug);o.value=path;$('studio-items').append(o);$('studio-items').value=path;await choose(path,text);persist();}catch(e){status(e.message);}finally{busy=false;buttons();}
  };
  $('studio-discard').onclick=async()=>{if(!selected||!confirm('放弃此内容的本地草稿？'))return;busy=true;buttons();try{await saving;await clearDraft(draftKey(selected));const path=selected;const r=await getRemote();entries=r.entries;if(entries.some(e=>e.path===path))await choose(path);else{selected='';value='';original=null;conflict=false;$('studio-fields').replaceChildren();const option=[...$('studio-items').options].find(o=>o.value===path);option?.remove();status('草稿已清除');if($('studio-items').options.length){$('studio-items').selectedIndex=0;await choose($('studio-items').value);}}}catch(e){status(e.message);}finally{busy=false;buttons();}};
  $('studio-publish').onclick=async()=>{
    if(busy||conflict||!selected||!original||value===original.text)return;
    const path=selected,text=value,baseSha=original.sha;
    if(path===portfolioPath){
      try{const data=JSON.parse(text),base=JSON.parse(original.text);if(!Array.isArray(data)||data.length!==base.length||data.some((p,i)=>p.id!==base[i].id||p.path!==base[i].path||p.group!==base[i].group||['zh','en'].some(l=>Object.keys(fields).some(k=>typeof p[l]?.[k]!=='string'||!p[l][k].trim()))))throw Error();}catch{status('作品集必填字段不完整或结构异常');return;}
    }else{
      const match=text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
      if(!validArticle(path)||!match||!match[2].trim()||!/^title:\s*[^\s]+/m.test(match[1])||/^title:\s*(?:""|'')\s*$/m.test(match[1])){status('请填写文章标题和正文');return;}
    }
    if(!confirm('确认提交 '+path+'？内容及 Git 历史将公开；部署检查通过后才会上线。'))return;
    busy=true;buttons();
    try{
      await saving;
      const r=await getRemote();
      if((r.entries.find(e=>e.path===path)?.sha||null)!==baseSha){conflict=true;throw Error('远端内容已变化，草稿已保留。请复制草稿并重新读取后合并。');}
      const tree=await api(route('/git/trees'),'POST',{base_tree:r.tree,tree:[{path,mode:'100644',type:'blob',content:text}]});
      const c=await api(route('/git/commits'),'POST',{message:'Update public content: '+path,tree:tree.sha,parents:[r.head]});
      try{await api(route('/git/refs/heads/main'),'PATCH',{sha:c.sha,force:false});}catch(e){const check=await api(route('/git/ref/heads/main')).catch(()=>null);if(check?.object?.sha!==c.sha)throw e;}
      original={sha:null,text};await clearDraft(draftKey(path));receipt(c.sha);status('提交成功，等待部署验收。');const updated=await getRemote();entries=updated.entries;original.sha=entries.find(e=>e.path===path)?.sha||null;
    }catch(e){status('发布未确认或读取失败：'+e.message);}finally{busy=false;buttons();}
  };
  $('close-studio').onclick=async()=>{if(busy)return;await saving;dialog.close();};
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  return async()=>{if(!canOpen())return;dialog.showModal();await load('articles');};
}
