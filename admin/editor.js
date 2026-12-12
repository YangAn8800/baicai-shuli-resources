(() => {
  'use strict';
  const $ = name => document.getElementById(name);
  const E = globalThis.CatalogEditor;
  const C = globalThis.BaicaiCatalog;
  const examOptions = {
    location: ['北京','海淀','西城','东城','朝阳','八省','全国'],
    grade: ['高一','高二','高三'],
    stage: ['月考','期中','期末','联考','一模','二模','三模','高考模拟','高考'],
    subject: ['数学','物理','化学','生物','语文','英语','政治','历史','地理']
  };
  const keys = ['id','kind','title',...C.FIELDS,'summary','dateAdded','description','source'];
  const form = $('editor'), field = name => form.elements.namedItem(name);
  const pdfs = new Map(), changed = new Set();
  let data = null, editing = null, previewBlob = null, busy = false;
  const webRoot = new URL('../', location.href);
  function message(error) {
    $('error').textContent = error?.message || '';
    $('error').hidden = !error;
  }
  function localDate() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  }
  const text = (t, v) => {const n = document.createElement(t); n.textContent = v; return n;};
  function renderList() {
    const norm = s => s.normalize('NFKC').toLowerCase();
    const q = norm($('filter').value.trim());
    const shown = data.filter(a => norm([a.title,a.id,...C.examLabels(a.exam),...(a.tags || [])].join(' ')).includes(q));
    $('catalog').replaceChildren(...shown.map(a => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed',String(a.id === editing));
      b.append(text('strong',a.title), text('small',[...C.examLabels(a.exam).slice(1),a.dateAdded,changed.has(a.id) ? '已暂存' : ''].filter(Boolean).join(' · ')));
      b.onclick = () => {if (!busy) select(a.id);};
      li.append(b); return li;
    }));
    if (!shown.length) $('catalog').append(text('li',data.length ? '没有匹配的资料。' : '目录还没有资料。'));
    for (const [key, suggestions] of Object.entries(examOptions)) {
      $(field(key).list.id).replaceChildren(...[...new Set([...suggestions, ...data.map(a => a.exam?.[key]).filter(Boolean)])].map(value => {
        const o = document.createElement('option'); o.value = value; return o;
      }));
    }
    $('status').textContent = '目录共 ' + data.length + ' 条 · 本次暂存 ' + changed.size + ' 条';
    $('export-state').textContent = changed.size ? '暂存 ' + changed.size + ' 条资料，含 ' + pdfs.size + ' 份新增 PDF。' : '还没有本次暂存的改动。';
    $('export').disabled = !changed.size;
    $('import').disabled = !!changed.size;
  }
  function hidePreview() {
    if (previewBlob) URL.revokeObjectURL(previewBlob);
    previewBlob = null;
    $('preview-area').hidden = true;
    $('preview-pdf').removeAttribute('href');
  }
  function syncTitle() {
    const examMode = field('kind').value === 'exam';
    $('exam-fields').hidden = !examMode;
    $('manual-title').hidden = examMode;
    field('title').required = !examMode;
    field('title').disabled = examMode;
    const gradeLocked = examMode && C.isGaokao(field('stage').value.trim());
    if (gradeLocked) field('grade').value = '高三';
    for (const key of C.FIELDS) {
      field(key).required = examMode;
      field(key).disabled = !examMode;
    }
    field('grade').readOnly = gradeLocked;
    try {
      $('generated-title').textContent = C.examTitle(Object.fromEntries(C.FIELDS.map(key => [key, field(key).value])));
    } catch {
      $('generated-title').textContent = '填好试卷信息后生成';
    }
  }
  function select(id = null) {
    editing = id;
    const row = data.find(a => a.id === id);
    form.reset();
    $('fields').disabled = false;
    $('edit-title').textContent = row ? '编辑资料' : '新增资料';
    for (const k of ['id','title','summary','dateAdded','description','source'])
      field(k).value = row?.[k] ?? (k === 'dateAdded' ? localDate() : '');
    field('kind').value = !row || row.exam ? 'exam' : 'other';
    for (const key of C.FIELDS) field(key).value = row?.exam?.[key] || '';
    syncTitle();
    field('id').readOnly = !!row;
    field('pdf').required = !row;
    field('pdf').disabled = !!row;
    $('pdf-label').hidden = !!row;
    $('locked-file').hidden = !row;
    $('locked-file').textContent = row ? '原 PDF 保留：' + row.file : '';
    message(); hidePreview(); renderList();
  }
  function showPreview(row, file) {
    hidePreview();
    $('preview-meta').textContent = [...C.examLabels(row.exam), '收录：' + row.dateAdded].join(' · ');
    $('preview-heading').textContent = row.title;
    $('preview-summary').textContent = row.description || row.summary;
    $('preview-source').textContent = row.source || '';
    $('preview-source').hidden = !row.source;
    if (file) previewBlob = URL.createObjectURL(file);
    else if (pdfs.has(row.file)) previewBlob = URL.createObjectURL(new Blob([pdfs.get(row.file)],{type:'application/pdf'}));
    $('preview-pdf').href = previewBlob || new URL(row.file,webRoot).href;
    $('preview-area').hidden = false;
  }
  async function apply(save) {
    if (busy) return;
    message();
    if (!form.reportValidity()) return;
    busy = true;
    const controls = [$('fields'),$('add'),$('import')];
    controls.forEach(n => n.disabled = true);
    try {
      const vals = Object.fromEntries(keys.map(n => [n,field(n).value]));
      const file = editing ? null : field('pdf').files[0];
      const next = await E.upsert(data,vals,editing,file);
      if (save) {
        if (file) pdfs.set(next.entry.file,new Uint8Array(await file.arrayBuffer()));
        data = next.data;
        changed.add(next.entry.id);
        select(next.entry.id);
      }
      showPreview(next.entry,file);
    } catch(e) {message(e);}
    finally {
      busy = false;
      controls.forEach(n => n.disabled = false);
      renderList();
    }
  }
  function accept(next) {
    data = E.validateCatalog(next);
    $('add').disabled = false;
    select();
  }
  $('add').onclick = () => {select(); field('year').focus();};
  field('kind').addEventListener('change', syncTitle);
  for (const key of C.FIELDS) field(key).addEventListener('input', syncTitle);
  $('filter').oninput = () => {if (data) renderList();};
  $('import').onchange = async e => {
    const input = e.currentTarget, file = input.files[0];
    input.value = '';
    if (!file || changed.size) return;
    try {accept(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));}
    catch (error) {message(error);}
  };
  form.onsubmit = event => {event.preventDefault(); apply(true);};
  $('preview').onclick = () => apply(false);
  $('export').onclick = () => {
    try {
      const archive = E.archiveCatalog(data,pdfs), a = document.createElement('a');
      a.download = 'baicai-catalog-' + localDate() + '.zip';
      a.href = URL.createObjectURL(archive); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href),30000);
    } catch(e) {message(e);}
  };
  fetch(new URL('data/catalog.json',webRoot),{cache:'no-cache'}).then(r => {
    if (!r.ok) throw Error('无法连接线上目录。');
    return r.json();
  }).then(next => {if (data === null) accept(next);}).catch(() => {
    if (data === null) $('status').textContent = '暂时读不到线上目录。可选取原有 catalog.json 继续。';
  });
})();
