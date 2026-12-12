/* No network calls; used by the editor and its offline tests. */
(function (root, make) {
  const C = typeof module === 'object' && module.exports ? require('../assets/site.js') : root.BaicaiCatalog;
  const api = make(C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CatalogEditor = api;
})(globalThis, C => {
  'use strict';
  const idOK = v => typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) && v.length <= 80;
  const pathOK = v => typeof v === 'string' && v.endsWith('.pdf') &&
    v.split('/').every(p => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(p));
  const pageOK = v => typeof v === 'string' &&
    v.replace(/\/$/, '').split('/').every(p => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(p));
  const dateOK = v => {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z');
    return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === v;
  };
  const maxPdf = 20 * 1024 * 1024;
  const required = ['title', 'summary'];
  const maxLengths = {title:120, summary:300, description:2400, source:400};
  function textValue(v, label, key) {
    if (typeof v !== 'string' || !v.trim() && required.includes(key)) throw Error('请填写' + label + '。');
    const t = v.trim();
    if (t.length > maxLengths[key]) throw Error(label + '过长。');
    return t;
  }
  function validateCatalog(value) {
    C.readCatalog(value);
    const ids = new Set(), files = new Set();
    for (const a of value) {
      if (!a || !idOK(a.id) || ids.has(a.id) || !pathOK(a.file) || files.has(a.file.toLowerCase()) ||
        !dateOK(a.dateAdded) || (a.page && !pageOK(a.page)) ||
        required.some(k => typeof a[k] !== 'string' || !a[k].trim())) {
        throw Error('目录包含重复编号、重复文件路径或格式不正确的条目。');
      }
      ids.add(a.id); files.add(a.file.toLowerCase());
    }
    return value;
  }
  async function checkPdf(file) {
    if (!file || !/\.pdf$/i.test(file.name) || file.size < 8) throw Error('请选择有效的 PDF 文件。');
    if (file.size > maxPdf) throw Error('单份 PDF 不超过 20 MB。');
    const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...signature) !== '%PDF-') throw Error('该文件没有 PDF 文件头。');
  }
  async function upsert(catalog, values, originalId, file) {
    validateCatalog(catalog);
    const prev = originalId && catalog.find(a => a.id === originalId);
    if (originalId && !prev) throw Error('要编辑的资料已不在目录中。');
    const id = prev ? prev.id : values.id.trim();
    if (!idOK(id)) throw Error('资料编号只能用小写英文字母、数字和短横线，例如 2026-haidian-math。');
    const path = prev ? prev.file : 'files/' + id + '.pdf';
    if (!prev && catalog.some(a => a.id === id || a.file.toLowerCase() === path)) throw Error('编号或 PDF 路径已存在，请换一个编号。');
    if (!dateOK(values.dateAdded)) throw Error('请填写有效的收录日期。');
    const exam = values.kind === 'exam' ? C.makeExam(values) : null;
    const title = exam ? C.examTitle(exam) : textValue(values.title, '标题', 'title');
    const entry = {
      ...(prev || {id, file:path, format:'PDF', badge:'PDF', downloadName:id+'.pdf'}),
      title, summary:textValue(values.summary, '简介', 'summary'), dateAdded:values.dateAdded
    };
    if (exam) {
      entry.exam = exam;
      if (/^高[一二三]$/.test(exam.grade)) entry.category = '高中' + exam.subject;
      else delete entry.category;
      if (!entry.tags) entry.tags = [];
      if (entry.editions) {
        entry.editions = entry.editions.map(e => ({...e, downloadName:title + '_' + e.label + '.pdf'}));
        entry.downloadName = entry.editions.find(e => e.file === entry.file).downloadName;
      } else {
        const previousSuffix = prev?.downloadName?.match(/(_[^_]+)\.pdf$/i)?.[1] || '';
        entry.downloadName = title + previousSuffix + '.pdf';
      }
    } else {
      delete entry.exam;
      if (prev?.exam) delete entry.category;
    }
    for (const [k, label] of [['description','详细介绍'],['source','来源']]) {
      const s = textValue(values[k] || '', label, k);
      if (s) entry[k] = s; else delete entry[k];
    }
    if (!prev) {
      await checkPdf(file);
      entry.bytes = file.size;
    }
    const data = prev ? catalog.map(a => a.id === id ? entry : a) : [...catalog, entry];
    return {data:validateCatalog(data), entry};
  }
  const table = Uint32Array.from({length:256}, (_, n) => {
    for (let k = 0; k < 8; k++) n = (n & 1 ? 0xEDB88320 : 0) ^ (n >>> 1);
    return n >>> 0;
  });
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const b of bytes) crc = (crc >>> 8) ^ table[(crc ^ b) & 255];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  const enc = new TextEncoder();
  function archiveCatalog(catalog, staged = new Map()) {
    validateCatalog(catalog);
    return zip([
      ['data/catalog.json', enc.encode(JSON.stringify(catalog, null, 2) + '\n')],
      ...[...staged].map(([path, bytes]) => {
        if (!pathOK(path) || !catalog.some(a => a.file === path)) throw Error('PDF 暂存路径与目录不符。');
        return [path, bytes];
      })
    ]);
  }
  /* STORE method, CRC32, UTF-8 bit, central directory, classic ZIP. */
  function zip(entries) {
    const local = [], central = [];
    const seen = new Set();
    let offset = 0, directorySize = 0;
    if (entries.length > 65535) throw Error('文件数量超出导出限制。');
    for (const [name, data] of entries) {
      if (seen.has(name) || !(data instanceof Uint8Array) || data.length > 0xFFFFFFFF) throw Error('导出包含重复文件或超出大小限制。');
      seen.add(name);
      const path = enc.encode(name), crc = crc32(data);
      const localHeader = new Uint8Array(30 + path.length);
      const l = new DataView(localHeader.buffer);
      l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(6,0x800,true);
      l.setUint16(12,33,true); l.setUint32(14,crc,true); l.setUint32(18,data.length,true); l.setUint32(22,data.length,true);
      l.setUint16(26,path.length,true); localHeader.set(path,30);
      const dirHeader = new Uint8Array(46 + path.length);
      const d = new DataView(dirHeader.buffer);
      d.setUint32(0,0x02014b50,true); d.setUint16(4,20,true); d.setUint16(6,20,true); d.setUint16(8,0x800,true);
      d.setUint16(14,33,true); d.setUint32(16,crc,true); d.setUint32(20,data.length,true); d.setUint32(24,data.length,true);
      d.setUint16(28,path.length,true); d.setUint32(42,offset,true); dirHeader.set(path,46);
      local.push(localHeader,data); central.push(dirHeader);
      offset += localHeader.length + data.length; directorySize += dirHeader.length;
      if (offset + directorySize + 22 > 0xFFFFFFFF) throw Error('导出包过大。');
    }
    const footer = new Uint8Array(22), f = new DataView(footer.buffer);
    f.setUint32(0,0x06054b50,true); f.setUint16(8,entries.length,true); f.setUint16(10,entries.length,true);
    f.setUint32(12,directorySize,true); f.setUint32(16,offset,true);
    return new Blob([...local,...central,footer],{type:'application/zip'});
  }
  return {validateCatalog,checkPdf,upsert,archiveCatalog};
});
