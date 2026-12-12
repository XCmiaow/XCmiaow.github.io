const kinds = { photo:'摄影', travel:'旅行', writing:'文章', resource:'资源', project:'项目' };
const states = { material:'素材', draft:'草稿', ready:'待整理发布', archive:'归档' };
export function createInbox(api) {
  const $ = id => document.getElementById(id);
  let rows = [], busy = false;
  const status = text => { $('inbox-status').textContent = text; };
  const control = (tag, text) => Object.assign(document.createElement(tag), { textContent:text });
  function options(values, selected, label) {
    const el = document.createElement('select');
    el.setAttribute('aria-label', label);
    for (const [value, text] of Object.entries(values)) el.add(new Option(text, value));
    el.value = selected;
    return el;
  }
  function render() {
    const query = $('inbox-search').value.trim().toLowerCase();
    const filter = $('inbox-state').value;
    const matches = rows.filter(r => (!filter || r.state === filter) && r.name.toLowerCase().includes(query));
    const list = $('inbox-list');
    list.replaceChildren();
    for (const item of matches) {
      const row = control('div',''); row.className = 'inbox-row';
      const copy = control('div','');
      copy.append(control('strong',item.name),control('small',Math.ceil(item.size/1024)+' KB · '+item.createdAt.slice(0,10)+' · '+item.id.slice(0,8)));
      const kind = options(kinds,item.kind,'素材类型');
      const state = options(states,item.state,'素材状态');
      kind.disabled = state.disabled = busy;
      const update = async () => {
        if (busy) return;
        busy = true; render();
        try {
          const next = await api('inboxupdate',{id:item.id,kind:kind.value,state:state.value});
          rows = rows.map(r=>r.id===next.id?next:r);
          status('本机素材信息已保存。');
        } catch(e) { status(e.message); }
        finally { busy=false; render(); }
      };
      kind.onchange = state.onchange = update;
      const download = control('button','取回原件');
      download.type='button';download.disabled=busy;
      download.onclick=async()=>{
        if(busy)return;
        busy=true;render();status('正在校验原始素材…');
        try{
          const result=await api('inboxread',{id:item.id});
          const bytes=Uint8Array.from(atob(result.content),c=>c.charCodeAt(0));
          const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
          const link=document.createElement('a');link.href=url;link.download=result.name;
          document.body.append(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
          status('原始素材已通过哈希校验，已发起下载。');
        }catch(e){status(e.message);}
        finally{busy=false;render();}
      };
      row.append(copy,kind,state,download); list.append(row);
    }
    if(!matches.length) list.append(control('p','暂无匹配素材。'));
    for(const id of ['inbox-pick','inbox-save-text','inbox-refresh']) $(id).disabled=busy;
  }
  async function refresh() {
    if(busy)return;
    busy=true; render(); status('读取本机素材…');
    try { rows=(await api('inboxlist')).items; status(rows.length+' 份本机素材 · 不会自动发布'); }
    catch(e){status(e.message);}
    finally{busy=false;render();}
  }
  async function importFiles(files) {
    if(busy || !files.length)return;
    busy=true; render();
    let added=0, duplicates=0, errors=[];
    try {
      const kind=$('inbox-kind').value;
      for(const file of files){
        if(file.size===0 || file.size>25*1024*1024){errors.push(file.name+'：大小不符合要求');continue;}
        status('保存私人素材：'+file.name);
        try {
          const data=await new Promise((yes,no)=>{
            const reader=new FileReader();
            reader.onload=()=>yes(String(reader.result).split(',')[1]);
            reader.onerror=()=>no(Error('无法读取文件'));
            reader.readAsDataURL(file);
          });
          const result=await api('inboxadd',{name:file.name,kind,content:data});
          if(result.duplicate)duplicates++;else added++;
        } catch(e){errors.push(file.name+'：'+e.message);}
      }
      rows=(await api('inboxlist')).items;
      status('新增 '+added+' 份 · 完全相同内容 '+duplicates+' 份未重复保存'+(errors.length?' · '+errors.join('；'):''));
    }catch(e){status(e.message);}
    finally{busy=false;render();}
    return added+duplicates;
  }
  $('inbox-refresh').onclick=refresh;
  $('inbox-search').oninput=render;
  $('inbox-state').onchange=render;
  $('inbox-pick').onclick=()=>$('inbox-files').click();
  $('inbox-files').onchange=async e=>{const files=[...e.target.files];e.target.value='';await importFiles(files);};
  $('inbox-save-text').onclick=async()=>{
    const text=$('inbox-text').value;
    if(!text.trim()){status('请先输入文字。');return;}
    const file=new File([text],'note-'+new Date().toISOString().replace(/[:.]/g,'-')+'.md',{type:'text/markdown'});
    if(await importFiles([file]))$('inbox-text').value='';
  };
  $('inbox-drop').ondragover=e=>{e.preventDefault();};
  $('inbox-drop').ondrop=e=>{e.preventDefault();e.stopPropagation();void importFiles([...e.dataTransfer.files]);};
  return {refresh};
}
