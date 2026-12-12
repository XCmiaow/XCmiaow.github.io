export function validateRiverbound(rows) {
  if(!Array.isArray(rows))throw Error('川行专题清单无效');
  const slugs=new Set();
  for(const row of rows){
    if(!row||Object.keys(row).sort().join(',')!=='body,date,photos,slug,title'||
      typeof row.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)||row.slug.length>80||slugs.has(row.slug)||
      typeof row.title!=='string'||!row.title.trim()||row.title.length>160||
      typeof row.body!=='string'||row.body.length>100000||
      typeof row.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||new Date(row.date).toISOString().slice(0,10)!==row.date||
      !Array.isArray(row.photos)||!row.photos.length||row.photos.length>40)throw Error('川行专题的标题、日期、网址或照片无效');
    slugs.add(row.slug);
    const seen=new Set();
    for(const p of row.photos){
      if(!p||Object.keys(p).sort().join(',')!=='alt,caption,height,src,width'||
        typeof p.src!=='string'||!/^\/assets\/riverbound\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(p.src)||seen.has(p.src)||
        typeof p.alt!=='string'||!p.alt.trim()||p.alt.length>400||
        typeof p.caption!=='string'||p.caption.length>1000||
        !Number.isSafeInteger(p.width)||!Number.isSafeInteger(p.height)||p.width<1||p.height<1||p.width>30000||p.height>30000)throw Error('川行照片的路径、描述或尺寸无效');
      seen.add(p.src);
    }
  }
  return rows;
}
