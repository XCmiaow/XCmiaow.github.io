import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { resolve, relative, isAbsolute, sep, join } from 'node:path';
import { mkdir, realpath, readFile, writeFile, rename, lstat } from 'node:fs/promises';

const MAX = 25 * 1024 * 1024;
const validName = name => typeof name === 'string' && name.length <= 180 &&
  name.trim() === name && name.length > 0 && !name.startsWith('.') &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(name);
const states = new Set(['material', 'draft', 'ready', 'archive']);
const kinds = new Set(['photo', 'travel', 'writing', 'resource', 'project']);
const inside = (base, target) => {
  const rel = relative(base, target);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));
};
const check = (ok, message) => { if (!ok) throw Error(message); };

export function createPrivateWorkspace({
  directory = process.env.FLUXIAN_WORKSPACE_DIR || join(homedir(), 'FLUXIAN-Workspace'),
  repository = process.cwd(),
} = {}) {
  let queue = Promise.resolve();
  async function location() {
    const repo = await realpath(repository);
    const requested = resolve(directory);
    check(!inside(resolve(repository), requested) && !inside(repo, requested), '私人素材目录不能位于公开仓库内。');
    await mkdir(requested, { recursive: true, mode: 0o700 });
    const root = await realpath(requested);
    check(!inside(repo, root) && !inside(root, repo), '素材目录必须与公开仓库完全分离。');
    const assets = join(root, 'Inbox');
    await mkdir(assets, { recursive: true, mode: 0o700 });
    const actual = await realpath(assets);
    check(inside(root, actual) && !inside(repo, actual) && !(await lstat(assets)).isSymbolicLink(), '素材目录不能链接至仓库或其他位置。');
    return { root, assets, index: join(root, 'inbox-index.json') };
  }
  async function readIndex(place) {
    let text;
    try {
      const stat = await lstat(place.index);
      check(stat.isFile() && !stat.isSymbolicLink(), '素材索引不能是符号链接。');
      text = await readFile(place.index, 'utf8');
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    const rows = JSON.parse(text);
    check(Array.isArray(rows) && rows.every(r => /^[a-f0-9]{64}$/.test(r.id) &&
      validName(r.name) && states.has(r.state) && kinds.has(r.kind) &&
      Number.isSafeInteger(r.size) && r.size > 0), '素材索引格式有误，请从本地备份修复。');
    return rows;
  }
  async function saveIndex(place, rows) {
    const tmp = join(place.root, '.inbox-' + randomUUID() + '.tmp');
    await writeFile(tmp, JSON.stringify(rows, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(tmp, place.index);
  }
  function serial(work) {
    const task = queue.then(work);
    queue = task.catch(() => {});
    return task;
  }
  return {
    list: () => serial(async () => readIndex(await location())),
    read: input => serial(async () => {
      check(typeof input.id === 'string' && /^[a-f0-9]{64}$/.test(input.id), '素材标识无效。');
      const place = await location(), rows = await readIndex(place);
      const item = rows.find(r => r.id === input.id);
      check(item, '没有找到该素材。');
      const filename = join(place.assets, item.id);
      const stat = await lstat(filename);
      check(stat.isFile() && !stat.isSymbolicLink() && stat.size === item.size && stat.size <= MAX, '原始素材大小或存储位置异常。');
      const bytes = await readFile(filename);
      check(createHash('sha256').update(bytes).digest('hex') === item.id, '素材哈希不一致，请检查备份。');
      return { name: item.name, content: bytes.toString('base64') };
    }),
    add: input => serial(async () => {
      check(validName(input.name), '文件名不合法。');
      check(kinds.has(input.kind), '未知素材类型。');
      check(typeof input.content === 'string' && input.content.length <= Math.ceil(MAX / 3) * 4 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(input.content), '素材编码无效或超过 25 MiB。');
      const bytes = Buffer.from(input.content, 'base64');
      check(bytes.length > 0 && bytes.length <= MAX, '素材为空或超过 25 MiB。');
      const id = createHash('sha256').update(bytes).digest('hex');
      const place = await location(), rows = await readIndex(place);
      const existing = rows.find(r => r.id === id);
      if (existing) return { item: existing, duplicate: true };
      const filename = join(place.assets, id);
      try {
        await writeFile(filename, bytes, { flag: 'wx', mode: 0o600 });
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const stat = await lstat(filename);
        check(stat.isFile() && !stat.isSymbolicLink(), '素材存储位置异常。');
        check(createHash('sha256').update(await readFile(filename)).digest('hex') === id, '素材哈希不一致。');
      }
      const item = { id, name: input.name, size: bytes.length, kind: input.kind, state: 'material', createdAt: new Date().toISOString() };
      rows.unshift(item);
      await saveIndex(place, rows);
      return { item, duplicate: false };
    }),
    update: input => serial(async () => {
      check(/^[a-f0-9]{64}$/.test(input.id) && states.has(input.state) && kinds.has(input.kind), '素材状态无效。');
      const place = await location(), rows = await readIndex(place);
      const item = rows.find(r => r.id === input.id);
      check(item, '没有找到该素材。');
      item.state = input.state;
      item.kind = input.kind;
      item.updatedAt = new Date().toISOString();
      await saveIndex(place, rows);
      return item;
    }),
  };
}
