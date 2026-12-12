// 中文宝宝起名 · 预产期区间排盘脚本（离线确定性）
// 用途：宝宝未出生、已知预产期区间时，枚举区间内每日的「四柱(缺时柱) + 日主五行」，
//       供命理「分档初判」用（五格/三才/生肖与出生日期无关，另行用 score.mjs 锁死）。
// 用法：
//   node bazi-range.mjs 2027-03-01 2027-03-15
//   node bazi-range.mjs 2027-03-01            （单日，等价于起止同一天）
//
// 说明与边界（务必如实告知用户，不做科学预测）：
//   · 日柱：按儒略日(JDN)对 60 取模，精确、已核验（锚点 2000-01-01=戊午、2001-09-08=甲戌）。
//   · 年柱：按 (年-4) mod 60，以「立春(约2/4)」为界；范围跨立春或 1-2 月时需人工复核。
//   · 月柱：按「节」近似定月支（立春=寅…寒露=戌…小寒=丑），节气日逐年±1天，跨节气请人工复核。
//   · 时柱：未知（未出生），故喜用神只能「初判」，出生后补时辰再精确定盘。

const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
// 天干五行 / 阴阳
const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const GAN_YY = { 甲: '阳', 乙: '阴', 丙: '阳', 丁: '阴', 戊: '阳', 己: '阴', 庚: '阳', 辛: '阴', 壬: '阳', 癸: '阴' };
// 地支五行 / 生肖
const ZHI_WX = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const ZHI_SX = { 子: '鼠', 丑: '牛', 寅: '虎', 卯: '兔', 辰: '龙', 巳: '蛇', 午: '马', 未: '羊', 申: '猴', 酉: '鸡', 戌: '狗', 亥: '猪' };

// 儒略日 JDN（Fliegel–Van Flandern，整数运算，公历）
function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy
    + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

// JDN → 公历（仅用于显示）
function fromJdn(j) {
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const e = Math.floor((4 * c + 3) / 1461);
  const f = c - Math.floor(1461 * e / 4);
  const g = Math.floor((5 * f + 2) / 153);
  const day = f - Math.floor((153 * g + 2) / 5) + 1;
  const month = g + 3 - 12 * Math.floor(g / 10);
  const year = 100 * b + e - 4800 + Math.floor(g / 10);
  return [year, month, day];
}

// 日柱：index = (JDN - 2451491) mod 60，0=甲子（已核验）
function dayGanzhi(y, m, d) {
  const idx = ((jdn(y, m, d) - 2451491) % 60 + 60) % 60;
  return { index: idx, gan: GAN[idx % 10], zhi: ZHI[idx % 12] };
}

// 年柱：(年-4) mod 60，立春(约2/4)前归上一年
function yearGanzhi(y, m, d) {
  const beforeLichun = m < 2 || (m === 2 && d < 4);
  const yy = beforeLichun ? y - 1 : y;
  const g = ((yy - 4) % 10 + 10) % 10;
  const z = ((yy - 4) % 12 + 12) % 12;
  return { gan: GAN[g], zhi: ZHI[z], beforeLichun };
}

// 月柱：按「节」近似定月支，再五虎遁定月干
// 节（月起点，近似日）：小寒1/6 立春2/4 惊蛰3/6 清明4/5 立夏5/6 芒种6/6 小暑7/7
//                       立秋8/8 白露9/8 寒露10/8 立冬11/7 大雪12/7
const JIE = [
  { zhi: '丑', m: 1, d: 6 }, { zhi: '寅', m: 2, d: 4 }, { zhi: '卯', m: 3, d: 6 },
  { zhi: '辰', m: 4, d: 5 }, { zhi: '巳', m: 5, d: 6 }, { zhi: '午', m: 6, d: 6 },
  { zhi: '未', m: 7, d: 7 }, { zhi: '申', m: 8, d: 8 }, { zhi: '酉', m: 9, d: 8 },
  { zhi: '戌', m: 10, d: 8 }, { zhi: '亥', m: 11, d: 7 }, { zhi: '子', m: 12, d: 7 },
];
function monthZhi(y, m, d) {
  const today = jdn(y, m, d);
  let cur = { zhi: '寅', m: 2, d: 4 }; // 兜底
  for (const j of JIE) {
    if (jdn(y, j.m, j.d) <= today) cur = j; else break;
  }
  return cur.zhi;
}
// 五虎遁：年干 → 寅月天干
const WUHU = { 甲: '丙', 乙: '戊', 丙: '庚', 丁: '壬', 戊: '甲', 己: '丙', 庚: '戊', 辛: '庚', 壬: '壬', 癸: '甲' };
function monthGanzhi(yearGan, y, m, d) {
  const zhi = monthZhi(y, m, d);
  const zhiIdx = ZHI.indexOf(zhi);
  const yinGanIdx = GAN.indexOf(WUHU[yearGan]);
  const ganIdx = ((yinGanIdx + (zhiIdx - 2)) % 10 + 10) % 10;
  return { gan: GAN[ganIdx], zhi };
}

function fmt(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function run(start, end) {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const startJ = jdn(sy, sm, sd), endJ = jdn(ey, em, ed);
  if (endJ < startJ) throw new Error('结束日期早于开始日期');

  const rows = [];
  for (let j = startJ; j <= endJ; j++) {
    const [y, m, d] = fromJdn(j);
    const yg = yearGanzhi(y, m, d);
    const mg = monthGanzhi(yg.gan, y, m, d);
    const dg = dayGanzhi(y, m, d);
    rows.push({
      date: fmt(y, m, d), y: `${yg.gan}${yg.zhi}`, m: `${mg.gan}${mg.zhi}`,
      day: `${dg.gan}${dg.zhi}`, dayWx: GAN_WX[dg.gan], dayYy: GAN_YY[dg.gan],
      zodiac: ZHI_SX[yg.zhi], yearBranch: yg.zhi,
    });
  }

  const groups = {};
  for (const r of rows) (groups[r.dayWx] = groups[r.dayWx] || []).push(r.date);

  return { rows, groups };
}

const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isCli) {
  const [start, end] = process.argv.slice(2);
  if (!start) { console.log('用法: node bazi-range.mjs <开始日期> [结束日期]   如 2027-03-01 2027-03-15'); process.exit(0); }
  const { rows, groups } = run(start, end || start);

  const [sy, sm, sd] = start.split('-').map(Number);
  const yg0 = yearGanzhi(sy, sm, sd);
  const mg0 = monthGanzhi(yg0.gan, sy, sm, sd);
  console.log(`=== 预产期区间排盘（缺时柱，喜用神仅可初判）===`);
  console.log(`区间 ${start} ~ ${end}  共 ${rows.length} 天`);
  console.log(`年柱 ${yg0.gan}${yg0.zhi}（生肖 ${ZHI_SX[yg0.zhi]}）· 月柱 ${mg0.gan}${mg0.zhi}（跨节气请复核）\n`);
  console.log('| 日期 | 年 | 月 | 日柱 | 日主五行 | 阴阳 |');
  console.log('|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.date} | ${r.y} | ${r.m} | ${r.day} | ${r.dayWx} | ${r.dayYy} |`);
  console.log('\n--- 日主五行分组（同档共用一套喜用神初判方向）---');
  for (const [wx, dates] of Object.entries(groups)) {
    console.log(`${wx}日主（${dates.length}天）: ${dates.join('、')}`);
  }
}

export { run, dayGanzhi, yearGanzhi, monthGanzhi, jdn, GAN_WX, ZHI_SX };
