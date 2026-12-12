(() => {
  'use strict';
  const $ = name => document.getElementById(name);
  const E = globalThis.CatalogEditor;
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
    const shown = data.filter(a => norm([a.title,a.id,a.category,...a.tags].join(' ')).includes(q));
    $('catalog').replaceChildren(...shown.map(a => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed',String(a.id === editing));
      b.append(text('strong',a.title), text('small',[a.category,a.dateAdded,changed.has(a.id) ? '已暂存' : ''].filter(Boolean).join(' · ')));
      b.onclick = () => {if (!busy) select(a.id);};
      li.append(b); return li;
    }));
    if (!shown.length) $('catalog').append(text('li',data.length ? '没有匹配的资料。' : '目录还没有资料。'));
    $('categories').replaceChildren(...[...new Set(data.map(a => a.category))].map(c => {
      const o = document.createElement('option'); o.value = c; return o;
    }));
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
  function select(id = null) {
    editing = id;
    const row = data.find(a => a.id === id);
    form.reset();
    $('fields').disabled = false;
    $('edit-title').textContent = row ? '编辑资料' : '新增资料';
    for (const k of ['id','title','category','summary','dateAdded','description','source'])
      field(k).value = row?.[k] ?? (k === 'dateAdded' ? localDate() : '');
    field('tags').value = row?.tags.join('，') || '';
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
    $('preview-meta').textContent = row.category + ' · ' + row.dateAdded +
      (row.tags.length ? ' · ' + row.tags.join(' · ') : '');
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
      const vals = Object.fromEntries(['id','title','category','summary','dateAdded','tags','description','source'].map(n => [n,field(n).value]));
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
  $('add').onclick = () => {select(); field('title').focus();};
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
