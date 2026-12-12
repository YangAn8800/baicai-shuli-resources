const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readState, writeState, readCatalog, filterCatalog, paginate, safePart, examTitle, makeExam } = require('../assets/site.js');
const root = path.resolve(__dirname, '..');
const data = readCatalog(JSON.parse(fs.readFileSync(path.join(root, 'data/catalog.json'), 'utf8')));
for (const item of data) {
  for (const version of item.editions || [item]) {
    const source = fs.readFileSync(path.join(root, version.file));
    assert.equal(source.subarray(0, 5).toString(), '%PDF-', version.file + ' must be a PDF');
    if (version.bytes) assert.equal(source.length, version.bytes, version.file + ' does not match catalog byte count');
  }
  if (item.page) assert.ok(fs.existsSync(path.join(root, item.page, 'index.html')), item.page + ' is missing');
}
const exam = (year, location, grade, stage, subject) => makeExam({year, location, grade, stage, subject});
const haidian = exam('2026','海淀','高三','期中','数学');
const beijing = exam('2021','北京','高一','高考','数学');
const physics = exam('2025','海淀','高二','期末','物理');
assert.equal(examTitle(haidian), '2026海淀高三期中数学');
assert.equal(examTitle(beijing), '2021北京高考数学');
assert.equal(beijing.grade, '高三');
assert.equal(examTitle(exam('2021','八省','','高考模拟','数学')), '2021八省高考模拟数学');
assert.throws(() => exam('26','北京','高三','期中','数学'));
assert.throws(() => exam('2026','海/淀','高三','期中','数学'));
const forTest = [
  { id:'practice-2026', exam:haidian, title:examTitle(haidian), tags:['试卷','导数'], dateAdded:'2026-12-08', file:'practice.pdf', summary:'22 题逐题解答' },
  { id:'physics', exam:physics, title:examTitle(physics), dateAdded:'2026-05-13', file:'motion.pdf', summary:'匀速圆周运动' },
  { id:'gaokao-2021', exam:beijing, title:examTitle(beijing), dateAdded:'2026-06-05', file:'gaokao.pdf', summary:'完整试卷' },
  { id:'handout', title:'绝对值讲义', dateAdded:'2026-01-01', file:'abs.pdf', summary:'绝对值不等式练习' }
];
assert.doesNotThrow(() => readCatalog(forTest));
assert.throws(() => readCatalog([{...forTest[0],title:'错标题'}]));
assert.throws(() => readCatalog([{...forTest[2],exam:{...beijing,grade:'高一'}}]));
const get = (params) => filterCatalog(forTest, readState(new URLSearchParams(params))).map(a => a.id);
assert.deepEqual(get({}), ['practice-2026','gaokao-2021','physics','handout']);
assert.deepEqual(get({sort:'oldest'}), ['handout','physics','gaokao-2021','practice-2026']);
assert.equal(get({sort:'title'}).length, 4);
assert.deepEqual(get({q:'２０２６ 海淀 导数',year:'2026',location:'海淀',grade:'高三',stage:'期中',subject:'数学'}), ['practice-2026']);
assert.deepEqual(get({label:'ignored',location:'海淀',subject:'物理'}), ['physics']);
assert.deepEqual(get({location:'海淀',stage:'高考'}), []);
assert.deepEqual(get({grade:'高三'}), ['practice-2026','gaokao-2021']);
assert.deepEqual(get({q:'绝对值'}), ['handout']);
assert.deepEqual(get({category:'高中数学',tag:'导数'}), ['practice-2026']);
assert.deepEqual(get({q:'不存在'}), []);
const state = readState(new URLSearchParams({q:'数学',year:'2026',location:'海淀',grade:'高三',stage:'期中',subject:'数学',sort:'oldest'}));
assert.deepEqual(readState(writeState(state)), state);
assert.equal(readState('page=2').page, 2);
assert.equal(readState('page=1.5').page, 1);
assert.equal(readState('page=-2').page, 1);
assert.equal(writeState({...state, page: 2}).includes('page=2'), true);
assert.equal(writeState({...state, page: 1}).includes('page='), false);
const many = Array.from({length: 19}, (_, i) => i + 1);
assert.deepEqual(paginate(many, 2), {page: 2, total: 3, items: [9,10,11,12,13,14,15,16]});
assert.deepEqual(paginate(many, 99), {page: 3, total: 3, items: [17,18,19]});
assert.deepEqual(paginate([], 2), {page: 1, total: 1, items: []});
assert.equal(writeState(readState('id=abc&next=https%3A%2F%2Fexample.com')), '');
for (const p of ['https://example.com/test.pdf', '../test.pdf','test/../a.pdf','/%2e%2e/a.pdf','a//b.pdf','a%2fb.pdf']) assert.equal(safePart(p), false);
assert.throws(() => readCatalog([{...forTest[0],dateAdded:'2026-02-31'}]));
assert.throws(() => readCatalog([forTest[0],forTest[0]]));
assert.throws(() => readCatalog([{...forTest[0],file:'../outside.pdf'}]));
const editions = [
  {label:'无答案版',file:'practice.pdf',pages:6,bytes:30},
  {label:'逐题解答版',file:'pract-sols.pdf',pages:7,bytes:40}
];
assert.doesNotThrow(() => readCatalog([{...forTest[0],editions}]));
assert.throws(() => readCatalog([{...forTest[0],editions:editions.map(e => ({...e,file:'practice.pdf'}))}]));
assert.throws(() => readCatalog([{...forTest[0],editions:[editions[0],{...editions[1],file:'../outside.pdf'}]}]));
assert.throws(() => readCatalog([{...forTest[0],editions:[editions[0],{...editions[1],pages:0}]}]));
const admin = require('../admin/core.js');
async function checkEditor() {
  const a = data[0];
  const saved = await admin.upsert(data, {...a,...a.exam,kind:'exam'}, a.id);
  assert.deepEqual(saved.entry, a);
  const b = data[1];
  const updated = await admin.upsert(data, {...b,...b.exam,kind:'exam',stage:'期末'}, b.id);
  assert.equal(updated.entry.title,'2026海淀高三期末数学');
  assert.deepEqual(updated.entry.editions.map(e => e.file), b.editions.map(e => e.file));
  assert.equal(updated.entry.editions[0].downloadName, '2026海淀高三期末数学_无答案版.pdf');
  assert.ok(admin.archiveCatalog(updated.data).size > 0);
  console.log('PASS: catalog, paper naming, five facets, search, sort, pagination, links and editor.');
}
checkEditor().catch(e => {console.error(e);process.exitCode=1;});
