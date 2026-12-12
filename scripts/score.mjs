// 中文宝宝起名 · 五格三才评分脚本（离线确定性，真实康熙笔画）
// 依赖：shunshi-naming-core / shunshi-kangxi-core（npm install）
// 用法：
//   node score.mjs 张 明轩           → 单姓+双字名
//   node score.mjs 张 明德文         → 单姓+三字名（字辈扩展公式）
//   node score.mjs --best 张 鼠      → 本姓适用的五格全吉模型 + 每个范式可用落字
import { totalKangxiStrokes, searchChars } from 'shunshi-kangxi-core';
import { wuge, sancai, shuliLevel, judgeCharAllZodiacs } from 'shunshi-naming-core';
import { POOL, WANGHONG } from './pool.mjs';

const isBad = (n) => ['凶', '大凶'].includes(shuliLevel(n));

// 校验字符可识别为汉字（查得到康熙笔画）；占位符/生僻字（如 X）查不到 → 抛错
function strokesOrThrow(ch) {
  const n = totalKangxiStrokes(ch);
  if (n == null || Number.isNaN(n)) {
    throw new Error(`「${ch}」不是可识别的汉字（查无康熙笔画），请填入实际汉字、勿用占位符（如 X）。`);
  }
  return n;
}

// 单姓 + 三字名（如 张明德文）的扩展五格公式
function grids4(surnameStrokes, [a, b, c]) {
  return {
    tian: surnameStrokes + 1,
    ren: surnameStrokes + a,
    di: a + b,
    wai: c + 1,
    zong: surnameStrokes + a + b + c,
    chars: [a, b, c],
  };
}

function scoreName(surname, given, zodiac = '鼠') {
  const s = strokesOrThrow(surname);
  const gs = [...given].map(strokesOrThrow);
  const g = gs.length === 3
    ? grids4(s, gs)
    : { ...wuge([s], gs), chars: gs };
  const { tian, ren, di, wai, zong } = g;
  const sc = sancai(tian, ren, di);
  const levels = { tian: shuliLevel(tian), ren: shuliLevel(ren), di: shuliLevel(di), wai: shuliLevel(wai), zong: shuliLevel(zong) };
  const bad = Object.values(levels).filter((l) => ['凶', '大凶'].includes(l)).length;
  const zodiacArr = [...given].map((ch) => {
    const m = judgeCharAllZodiacs(ch).find((z) => z.zodiac === zodiac);
    return m ? `${ch}(${m.verdict})` : `${ch}(?)`;
  });
  return {
    surname, given,
    strokes: { [surname]: s, ...Object.fromEntries([...given].map((c, i) => [c, gs[i]])) },
    grids: { tian, ren, di, wai, zong },
    levels,
    sancai: { combo: sc.combo, level: sc.level, text: sc.text },
    bad,
    zodiac: zodiacArr,
    zodiacLabel: zodiac,
  };
}

function formatScore(r) {
  const g = r.grids;
  return [
    `${r.surname}${r.given}  (康熙笔画: ${Object.entries(r.strokes).map(([k, v]) => `${k}=${v}`).join(' ')})`,
    `五格: 天${g.tian}(${r.levels.tian}) 人${g.ren}(${r.levels.ren}) 地${g.di}(${r.levels.di}) 外${g.wai}(${r.levels.wai}) 总${g.zong}(${r.levels.zong})`,
    `三才: ${r.sancai.combo}(${r.sancai.level})`,
    `凶数格: ${r.bad}  |  生肖(${r.zodiacLabel}): ${r.zodiac.join(' ')}`,
  ].join('\n');
}

// 枚举最佳五格模型（单姓双名约束：地格=人格-天格+外格，总格=人格+外格-1）
// 五格全吉（无凶/大凶）且三才吉/大吉，按人格数分组
function bestModels(maxStroke = 40) {
  const byRen = {};
  for (let tian = 1; tian <= maxStroke; tian++) {
    for (let ren = 1; ren <= maxStroke; ren++) {
      for (let wai = 1; wai <= maxStroke; wai++) {
        const di = ren - tian + wai;
        const zong = ren + wai - 1;
        if (di < 1 || di > 80 || zong < 1 || zong > 80) continue;
        const all = [tian, ren, di, wai, zong];
        if (all.some(isBad)) continue;
        const sc = sancai(tian, ren, di);
        if (!['吉', '大吉'].includes(sc.level)) continue;
        (byRen[ren] = byRen[ren] || []).push({ tian, ren, di, wai, zong, sancai: sc.combo, level: sc.level });
      }
    }
  }
  return byRen;
}

// 给定姓氏，枚举「五格全吉 + 三才吉」中天格=姓+1 的可用范式。
function bestForSurname(surname, zodiac = '鼠') {
  const s = strokesOrThrow(surname);
  const tian = s + 1;
  const byRen = bestModels();
  const models = [];
  for (const ren of Object.keys(byRen).map(Number).sort((a, b) => a - b)) {
    for (const m of byRen[ren]) if (m.tian === tian) models.push(m);
  }
  return { s, tian, models };
}

const GDL = { m: '男', f: '女', n: '' };
// 精选库中某康熙笔画数下可用的字（过滤网红字 + 该生肖忌字）
function poolCharsByStroke(strokes, zodiac) {
  const out = [];
  for (const [c, wx, gd] of POOL) {
    if (WANGHONG.has(c)) continue;
    if (totalKangxiStrokes(c) !== strokes) continue;
    const m = judgeCharAllZodiacs(c).find((x) => x.zodiac === zodiac);
    if (m && m.verdict === '忌') continue;
    const g = GDL[gd] || '';
    out.push(`${c}(${wx}${g ? '·' + g : ''})`);
  }
  return out;
}
function dictCount(strokes) {
  try { return searchChars({ strokes, commonOnly: true, limit: 7000 }).length; } catch { return '?'; }
}
function printBestForSurname(surname, zodiac) {
  const { s, tian, models } = bestForSurname(surname, zodiac);
  console.log(`=== ${surname}姓（康熙${s}画 · 天格${tian}）五格全吉/吉 + 三才吉 可用模型与落字 ===`);
  console.log(`生肖 ${zodiac}（忌字已过滤）· 候选字取自「精选库」，括号内为五行，男/女为性别倾向，空为通用`);
  const rows = models.map((m) => {
    const f1 = poolCharsByStroke(m.ren - s, zodiac);
    const f2 = poolCharsByStroke(m.wai - 1, zodiac);
    return { m, f1, f2, n: f1.length + f2.length };
  }).sort((a, b) => (b.n - a.n) || (a.m.ren - b.m.ren));
  console.log(`共 ${rows.length} 个可用模型（按可落字数降序）：\n`);
  rows.forEach(({ m, f1, f2 }, i) => {
    console.log(`【${i + 1}】天${m.tian} 人${m.ren}(${shuliLevel(m.ren)}) 地${m.di}(${shuliLevel(m.di)}) 外${m.wai}(${shuliLevel(m.wai)}) 总${m.zong}(${shuliLevel(m.zong)})  三才${m.sancai}(${m.level})`);
    console.log(`    首字需 ${m.ren - s} 画（精选库 ${f1.length} 字 / 康熙常用字库约 ${dictCount(m.ren - s)} 字）：${f1.join(' ') || '——'}`);
    console.log(`    次字需 ${m.wai - 1} 画（精选库 ${f2.length} 字 / 康熙常用字库约 ${dictCount(m.wai - 1)} 字）：${f2.join(' ') || '——'}`);
  });
}

// CLI
const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isCli) {
  const argv = process.argv.slice(2);
  try {
    if (argv[0] === '--best') {
      const surname = argv[1];
      if (!surname) { console.log('用法: node score.mjs --best <姓> [生肖]  例: node score.mjs --best 张 鼠'); process.exit(0); }
      printBestForSurname(surname, argv[2] || '鼠');
    } else {
      const [surname, given, zodiac] = argv;
      if (!surname || !given) { console.log('用法: node score.mjs <姓> <名> [生肖]  或  node score.mjs --best <姓> [生肖]'); process.exit(0); }
      console.log(formatScore(scoreName(surname, given, zodiac)));
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

export { scoreName, formatScore, bestModels, bestForSurname, poolCharsByStroke, totalKangxiStrokes };
