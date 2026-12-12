// 中文宝宝起名 · 批量候选生成器（离线确定性，真实康熙笔画）
// 用法：node generate.mjs <姓> <生肖> <性别 m/f> <字辈字?可空>
//   例：node generate.mjs 孔 鼠 m        → 自由取名 男名 排名
//       node generate.mjs 孔 鼠 m 某     → 含固定字辈「某X」轨
// 输出：只保留「合格名」（五格无凶/大凶 + 三才吉/大吉 + 生肖非忌），按优先级降序
import { totalKangxiStrokes } from 'shunshi-kangxi-core';
import { wuge, sancai, shuliLevel, judgeCharAllZodiacs } from 'shunshi-naming-core';
import { POOL, WANGHONG } from './pool.mjs';

// 过滤：网红字（生肖忌改由 judgeCharAllZodiacs 按生肖动态判定，不再硬编码 ZODIAC_JI 预过滤）
const valid = POOL.filter(([c]) => !WANGHONG.has(c));

function sancaiScore(l){return {大吉:100,吉:85,半吉:55,凶:20,大凶:5}[l] ?? 50;}
function levelPenalty(l){return {大凶:-40,凶:-25,半吉:-5}[l] ?? 0;}

function scoreGiven(surname, given, zodiac) {
  const s = totalKangxiStrokes(surname);
  const gs = [...given].map(totalKangxiStrokes);
  const g = gs.length === 3
    ? { tian:s+1, ren:s+gs[0], di:gs[0]+gs[1], wai:gs[2]+1, zong:s+gs[0]+gs[1]+gs[2] }
    : { ...wuge([s], gs) };
  const levels = { tian:shuliLevel(g.tian), ren:shuliLevel(g.ren), di:shuliLevel(g.di), wai:shuliLevel(g.wai), zong:shuliLevel(g.zong) };
  const sc = sancai(g.tian, g.ren, g.di);
  const z = [...given].map((ch) => {
    const m = judgeCharAllZodiacs(ch).find((x) => x.zodiac === zodiac);
    return m ? m.verdict : '平';
  });
  return { g, levels, sc, z, strokes: gs, givens:[...given] };
}

function priority(r) {
  let five = 0;
  for (const l of Object.values(r.levels)) five += levelPenalty(l);
  const sc = sancaiScore(r.sc.level);
  let zc = 0;
  for (const v of r.z) zc += (v === '宜' ? 8 : v === '忌' ? -8 : 0);
  const renB = {大吉:15,吉:10,半吉:2}[r.levels.ren] ?? 0;
  const zongB = {大吉:10,吉:6,半吉:1}[r.levels.zong] ?? 0;
  return five + sc + zc + renB + zongB;
}

function brief(r) {
  const g = r.g;
  const L = r.levels;
  const bad = Object.values(L).filter((l) => l === '凶' || l === '大凶').length;
  const yi = r.z.filter((v) => v === '宜').length, ji = r.z.filter((v) => v === '忌').length;
  return `天${g.tian}${L.tian}/人${g.ren}${L.ren}/地${g.di}${L.di}/外${g.wai}${L.wai}/总${g.zong}${L.zong}` +
    `|三才${r.sc.combo}(${r.sc.level})|凶格${bad}|生肖宜${yi}忌${ji}`;
}

function wuxingOf(ch){ const e = POOL.find(([c]) => c === ch); return e ? e[1] : '?'; }
function meaningOf(given){ return [...given].map((c) => POOL.find(([x]) => x === c)?.[3] ?? c).join('·'); }

// 「合格名」硬门槛：五格均无凶/大凶（凶格0）+ 三才吉/大吉 + 生肖非忌；红线（网红字）已在 valid 过滤
function isQualified(r) {
  if (Object.values(r.levels).some((l) => l === '凶' || l === '大凶')) return false;
  if (!['吉', '大吉'].includes(r.sc.level)) return false;
  if (r.z.some((v) => v === '忌')) return false;
  return true;
}

// 生成自由取名（双字名）：只保留合格名，返回全部（不切片）
function genFree(surname, gender, zodiac) {
  const pool = valid.filter(([, , gd]) => gd === gender || gd === 'n');
  const out = [];
  for (const [a] of pool) for (const [b] of pool) {
    if (a === b) continue;
    const r = scoreGiven(surname, a + b, zodiac);
    if (!isQualified(r)) continue;
    out.push({ name: a + b, r, pri: priority(r) });
  }
  out.sort((x, y) => y.pri - x.pri);
  return out;
}

// 生成固定字辈轨（某X）：只保留合格名，返回全部（不切片）
function genZibei(surname, zibei, gender, zodiac) {
  const pool = valid.filter(([, , gd]) => gd === gender || gd === 'n');
  const out = [];
  for (const [b] of pool) {
    if (b === zibei) continue;
    const r = scoreGiven(surname, zibei + b, zodiac);
    if (!isQualified(r)) continue;
    out.push({ name: zibei + b, r, pri: priority(r) });
  }
  out.sort((x, y) => y.pri - x.pri);
  return out;
}

// 五格模型签名（天格由姓固定，按 人·地·外·总 标识一个「最佳模型」）
function modelKey(r) {
  const g = r.g;
  return `${g.ren}-${g.di}-${g.wai}-${g.zong}`;
}

// 模型优劣排序键：三才等级 → 人格数理等级 → 可落字数（均降序，越优越靠前）
function modelSortKey(grp) {
  const r0 = grp[0].r;
  const sc = sancaiScore(r0.sc.level);
  const renB = { 大吉: 30, 吉: 20, 半吉: 10 }[r0.levels.ren] ?? 0;
  return [sc, renB, grp.length];
}

// 模型节头
function modelHead(x) {
  const g = x.r.g, L = x.r.levels;
  return `天${g.tian} 人${g.ren}(${L.ren}) 地${g.di}(${L.di}) 外${g.wai}(${L.wai}) 总${g.zong}(${L.zong})  三才${x.r.sc.combo}(${x.r.sc.level})`;
}

// 按「最佳模型」分组打印：全局名次贯穿（综合评分降序），节内同序，模型小节按优劣排
function printGrouped(list, surname, headLine) {
  console.log(headLine);
  const sorted = [...list].sort((a, b) => b.pri - a.pri);   // 全局名次 = 综合评分降序
  const rank = new Map(sorted.map((x, i) => [x, i + 1]));
  const groups = new Map();
  for (const x of sorted) {
    const k = modelKey(x.r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  const ordered = [...groups.values()].sort((a, b) => {
    const ka = modelSortKey(a), kb = modelSortKey(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  });
  for (const grp of ordered) {
    console.log(`\n【最佳模型】${modelHead(grp[0])}　·　${grp.length} 名`);
    for (const x of grp) {
      const wx = [...x.name].map(wuxingOf).join('');
      console.log(`  #${String(rank.get(x)).padStart(3)} ${surname}${x.name}　[${wx}]　${brief(x.r)}　寓意:${meaningOf(x.name)}　分:${x.pri}`);
    }
  }
  return sorted.length;
}

const [surname, zodiac, gender, zibei] = process.argv.slice(2);
if (!surname || !gender) { console.log('用法: node generate.mjs <姓> <生肖> <性别m/f> <字辈字?可空>'); process.exit(0); }

const z = zodiac || '鼠';
const gname = gender === 'm' ? '男' : '女';

const MAX = 100;   // 默认强制 100 条以上
const free = genFree(surname, gender, z);
printGrouped(free.slice(0, MAX), surname, `\n========== ${surname}姓 · 生肖${z} · ${gname}名 · 自由取名（双字名）· 按最佳模型分组（合格名共 ${free.length} 个，取前 ${MAX}） ==========`);

if (zibei) {
  const zb = genZibei(surname, zibei, gender, z);
  printGrouped(zb.slice(0, MAX), surname, `\n========== ${surname}姓 · 固定字辈「${zibei}」 · ${gname}名（${zibei}X）· 按最佳模型分组（合格名共 ${zb.length} 个，取前 ${MAX}） ==========`);
}
