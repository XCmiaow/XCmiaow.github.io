export function validateArticles(data) {
  if (!Array.isArray(data)) throw Error('文章列表格式错误');
  const slugs = new Set();
  for (const item of data) {
    if (!item || Object.keys(item).sort().join(',') !== 'body,date,slug,title' ||
        Object.values(item).some(value => typeof value !== 'string' || !value.trim())) {
      throw Error('公开文章仅可包含非空的标题、正文、日期和网址标识');
    }
    const {slug,date} = item;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || slugs.has(slug)) {
      throw Error('文章网址标识需唯一，限 80 位小写英文、数字和连接符');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10) !== date) throw Error('文章日期无效');
    slugs.add(slug);
  }
  return data;
}
