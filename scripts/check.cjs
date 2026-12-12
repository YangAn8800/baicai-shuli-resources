const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readState, writeState, readCatalog, filterCatalog, paginate, safePart } = require('../assets/site.js');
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
const forTest = [
  { id:'practice-2021', title:'2021 数学试卷', category:'高中数学', tags:['试卷','高考模拟'], dateAdded:'2026-12-08', file:'practice.pdf', summary:'22 题逐题解答' },
  { id:'motion', title:'向心力', category:'高中物理', tags:['讲义','圆周运动'], dateAdded:'2026-05-13', file:'motion.pdf', summary:'匀速圆周运动讲义'},
  { id:'absolute-value', title:'绝对值', category:'高中数学', tags:['讲义'], dateAdded:'2026-06-05', file:'abs.pdf', summary:'绝对值不等式练习' }
];
const get = (params) => filterCatalog(forTest, readState(new URLSearchParams(params))).map(a => a.id);
assert.deepEqual(get({}), ['practice-2021','absolute-value','motion']);
assert.deepEqual(get({sort:'oldest'}), ['motion','absolute-value','practice-2021']);
assert.equal(get({sort:'title'}).length, 3);
assert.deepEqual(get({q:'２０２１数学 高考模拟',category:'高中数学',tag:'试卷'}), ['practice-2021']);
assert.deepEqual(get({category:'高中物理',tag:'讲义'}), ['motion']);
assert.deepEqual(get({category:'高中物理',tag:'试卷'}), []);
assert.deepEqual(get({q:'不存在'}), []);
const state = readState(new URLSearchParams({q:'绝对值',category:'高中数学',tag:'讲义',sort:'oldest'}));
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
console.log('Catalog validation passed (' + data.length + ' live records); search, filters, sort, pagination, state round-trip and path validation passed.');
