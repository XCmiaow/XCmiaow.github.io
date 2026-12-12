const labels={project:'作品',article:'文章',resource:'资源',riverbound:'川行'};
export function createContentOverview(api){
  const $=id=>document.getElementById(id);
  let items=[],revision='',pending=false;
  function render(){
    const query=$('content-overview-query').value.normalize('NFKC').trim().toLowerCase();
    const type=$('content-overview-kind').value;
    const matches=items.filter(item=>(!type||item.type===type)&&[item.title,item.detail,item.path].join(' ').normalize('NFKC').toLowerCase().includes(query));
    const host=$('content-overview-list');host.replaceChildren();
    for(const item of matches){
      const row=document.createElement('div');row.className='content-overview-row';
      const text=document.createElement('div');
      const title=document.createElement('strong');title.textContent=item.title;
      const detail=document.createElement('small');detail.textContent=item.detail;
      const typeLabel=document.createElement('span');typeLabel.className='muted';typeLabel.textContent=labels[item.type];
      text.append(title,detail);row.append(text,typeLabel);host.append(row);
    }
    if(!matches.length){const p=document.createElement('p');p.className='muted';p.textContent='暂无匹配内容。';host.append(p);}
    $('content-overview-status').textContent=revision?'当前快照 '+revision.slice(0,7)+' · '+matches.length+' / '+items.length+' 项':'尚未读取仓库快照';
  }
  async function refresh(){
    if(pending)return;
    pending=true;$('content-overview-refresh').disabled=true;
    $('content-overview-status').textContent='读取当前仓库快照…';
    try{const result=await api('contentoverview');items=result.items;revision=result.head;render();}
    catch(e){$('content-overview-status').textContent=e.message;}
    finally{pending=false;$('content-overview-refresh').disabled=false;}
  }
  $('content-overview-refresh').onclick=refresh;
  $('content-overview-query').oninput=render;
  $('content-overview-kind').onchange=render;
  return {refresh};
}
