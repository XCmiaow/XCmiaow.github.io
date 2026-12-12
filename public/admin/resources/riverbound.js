import { readDraft,writeDraft,clearDraft } from './draft-store.js';

const key='riverbound';
export function createRiverbound(api,onPublished){
  const $=id=>document.getElementById(id);
  let head='',revision='',rows=[],uploads={},selected=-1,busy=false,loaded=false,dirty=false,urls=[];
  const status=t=>{$('riverbound-status').textContent=t;};
  const item=()=>rows[selected];
  const make=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t||''});
  const field=(id,value)=>{$(id).value=value||'';};
  const setBusy=v=>{busy=v;for(const id of ['riverbound-reload','riverbound-new','riverbound-pick','riverbound-delete','riverbound-save','riverbound-publish','riverbound-select','riverbound-slug','riverbound-title','riverbound-date','riverbound-body','riverbound-privacy'])$(id).disabled=v;for(const node of $('riverbound-photos').querySelectorAll('input,button')){if(v){node.dataset.previousDisabled=String(node.disabled);node.disabled=true;}else if(node.dataset.previousDisabled!==undefined){node.disabled=node.dataset.previousDisabled==='true';delete node.dataset.previousDisabled;}}};
  function sync(){
    const row=item();if(!row)return;
    row.slug=$('riverbound-slug').value.trim();row.title=$('riverbound-title').value.trim();
    row.date=$('riverbound-date').value;row.body=$('riverbound-body').value;
  }
  async function save(){
    sync();await writeDraft({head,revision,rows,uploads,selected},key);status('川行草稿已保存在本机浏览器。');
  }
  let saveTimer;
  function changed(){
    dirty=true;$('riverbound-privacy').checked=false;
    clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(!busy)void save().catch(e=>status(e.message));},250);
  }
  function render(){
    for(const u of urls)URL.revokeObjectURL(u);urls=[];
    const select=$('riverbound-select');select.replaceChildren();
    rows.forEach((row,i)=>select.add(new Option(row.title||'未命名专题',String(i))));
    if(!rows.length)select.add(new Option('暂无专题','-1'));
    if(selected>=rows.length)selected=rows.length-1;select.value=String(selected);
    const row=item();$('riverbound-editor').hidden=!row;
    $('riverbound-photos').replaceChildren();
    if(!row)return;
    field('riverbound-slug',row.slug);field('riverbound-title',row.title);field('riverbound-date',row.date);field('riverbound-body',row.body);
    row.photos.forEach((photo,i)=>{
      const wrap=make('div');wrap.className='riverbound-photo-row';
      wrap.draggable=true;wrap.ondragstart=e=>{if(busy){e.preventDefault();return;}e.dataTransfer.setData('application/x-riverbound-photo',String(i));e.dataTransfer.effectAllowed='move';};
      wrap.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-riverbound-photo')){e.preventDefault();e.stopPropagation();}};
      wrap.ondrop=e=>{const from=e.dataTransfer.getData('application/x-riverbound-photo');if(busy||!from)return;e.preventDefault();e.stopPropagation();const n=Number(from);if(!Number.isInteger(n)||n<0||n>=row.photos.length||n===i)return;sync();row.photos.splice(i,0,...row.photos.splice(n,1));changed();render();};
      const image=make('img');image.alt=photo.alt;image.width=photo.width;image.height=photo.height;image.loading='lazy';
      const file=uploads['public'+photo.src];if(file){const url=URL.createObjectURL(file);urls.push(url);image.src=url;}else image.alt='已保存照片 · '+photo.alt;
      const fields=make('div');
      const alt=make('input');alt.value=photo.alt;alt.setAttribute('aria-label','照片替代描述');alt.placeholder='照片内容描述';
      const caption=make('input');caption.value=photo.caption;caption.setAttribute('aria-label','图注');caption.placeholder='图注（可选）';
      alt.oninput=()=>{photo.alt=alt.value;changed();};caption.oninput=()=>{photo.caption=caption.value;changed();};
      fields.append(alt,caption);
      const tools=make('div');tools.className='tools';
      if(!file){const preview=make('button','预览成品');preview.type='button';preview.onclick=async()=>{preview.disabled=true;try{const result=await api('galleryasset',{src:photo.src});if(!image.isConnected)return;const bytes=Uint8Array.from(atob(result.content),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:result.mime}));urls.push(url);image.src=url;preview.remove();}catch(e){status(e.message);preview.disabled=false;}};tools.append(preview);}
      for(const [label,target] of [['上移',i-1],['下移',i+1]]){
        const btn=make('button',label);btn.type='button';btn.disabled=target<0||target>=row.photos.length;
        btn.onclick=()=>{sync();[row.photos[i],row.photos[target]]=[row.photos[target],row.photos[i]];changed();render();};tools.append(btn);
      }
      const remove=make('button','移除');remove.type='button';remove.onclick=()=>{sync();row.photos.splice(i,1);changed();render();};tools.append(remove);
      wrap.append(image,fields,tools);$('riverbound-photos').append(wrap);
    });
  }
  async function load(force=false){
    if(busy||loaded&&!force)return;
    if(force&&dirty&&!confirm('重新读取仓库会放弃当前本机草稿。确认继续？'))return;
    setBusy(true);
    try{
      const remote=await api('gallerylist');
      const draft=await readDraft(key);
      if(!force&&draft){({head,revision,rows,uploads,selected}=draft);dirty=true;status(revision===remote.revision?'已恢复本机草稿。':'已恢复草稿；远端已更新，提交前需重新核对。');}
      else{if(force)await clearDraft(key);head=remote.head;revision=remote.revision;rows=remote.rows;uploads={};selected=rows.length?0:-1;dirty=false;status('已读取仓库专题。');}
      loaded=true;render();
    }catch(e){status(e.message);}finally{setBusy(false);}
  }
  $('riverbound-reload').onclick=()=>void load(true);
  $('riverbound-select').onchange=()=>{sync();selected=Number($('riverbound-select').value);render();};
  $('riverbound-new').onclick=()=>{sync();rows.push({slug:'',title:'',date:new Date().toISOString().slice(0,10),body:'',photos:[]});selected=rows.length-1;changed();render();};
  $('riverbound-delete').onclick=()=>{if(!item()||!confirm('移除专题？只有正式发布后才会改变网站。'))return;rows.splice(selected,1);selected=Math.min(selected,rows.length-1);changed();render();};
  for(const id of ['riverbound-slug','riverbound-title','riverbound-date','riverbound-body'])$(id).oninput=()=>{sync();changed();};
  $('riverbound-pick').onclick=()=>$('riverbound-files').click();
  async function addPhotos(incoming){
    if(!item()||busy||!incoming.length)return;
    sync();setBusy(true);
    try{
      for(const file of incoming){
        if(!file.size||file.size>25*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('仅支持不超过25 MiB的 JPEG、PNG、WebP 成品。');
        const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);
        const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
        const src='/assets/riverbound/'+hash+'.'+({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' }[file.type]);
        if(item().photos.some(p=>p.src===src))continue;
        if(item().photos.length>=40)throw Error('单个专题最多40张照片。');
        const bitmap=await createImageBitmap(file);
        const width=bitmap.width,height=bitmap.height;bitmap.close();
        uploads['public'+src]=file;item().photos.push({src,width,height,alt:'',caption:''});
      }
      changed();render();await save();
    }catch(e){status(e.message);render();await save().catch(()=>{});}finally{setBusy(false);}
  }
  $('riverbound-files').onchange=e=>{const incoming=[...e.target.files];e.target.value='';void addPhotos(incoming);};
  $('riverbound-drop').ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();};
  $('riverbound-drop').ondrop=e=>{if(e.dataTransfer.files.length){e.preventDefault();e.stopPropagation();void addPhotos([...e.dataTransfer.files]);}};
  $('riverbound-save').onclick=()=>void save().catch(e=>status(e.message));
  $('riverbound-publish').onclick=async()=>{
    if(busy||!loaded)return;sync();
    if(!$('riverbound-privacy').checked){status('请先确认隐私与版权。');return;}
    if(!confirm('发布当前全部川行专题及引用照片？公开仓库历史不会因后续删除而消失。'))return;
    setBusy(true);
    try{
      await save();
      const used=new Set(rows.flatMap(r=>r.photos.map(p=>'public'+p.src)));
      const encoded={};let size=0;
      for(const [path,file] of Object.entries(uploads)){
        if(!used.has(path))continue;size+=file.size;if(size>85*1024*1024)throw Error('本次上传过大，请分批发布。');
        const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        encoded[path]=btoa(binary);
      }
      const result=await api('gallerypublish',{revision,rows,uploads:encoded,privacyReviewed:true});
      await clearDraft(key);head=result.sha;uploads={};dirty=false;onPublished(result.sha);loaded=false;const remote=await api('gallerylist');revision=remote.revision;rows=remote.rows;loaded=true;render();status('已提交，等待 L3 部署检查。');
    }catch(e){status(e.message+' · 本机草稿保留。');}finally{setBusy(false);}
  };
  return {load};
}
