/* 白菜数理资料库。资料清单由 data/catalog.json 提供，不依赖服务端。 */
(() => {
  'use strict';
  const LIMIT = 100;
  const PER_PAGE = 8;
  const validSort = new Set(['newest', 'oldest', 'title']);
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  const clean = (s) => String(s ?? '').trim();
  const normalize = (s) => clean(s).normalize('NFKC').toLowerCase();
  const safePart = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(s)
    && s.split('/').every((p, n, parts) => (p && p !== '.' && p !== '..') || (!p && n === parts.length - 1));
  const FACETS = Object.freeze(Object.fromEntries([
    ['year', '时间'], ['location', '地点'], ['grade', '年级'], ['stage', '阶段'], ['subject', '学科']
  ]));
  const FIELDS = Object.freeze(Object.keys(FACETS));
  const isGaokao = stage => stage === '高考' || stage === '高考模拟';
  function makeExam(values) {
    const exam = Object.fromEntries(FIELDS.map(key => [key, clean(values?.[key])]));
    if (isGaokao(exam.stage)) exam.grade = '高三';
    if (!/^[1-9][0-9]{3}$/.test(exam.year)) throw new Error('考试年份请填写四位数字。');
    for (const key of FIELDS.slice(1)) {
      if (!exam[key] || exam[key].length > 24 || /[\r\n\t<>:"/\\|?*]/.test(exam[key])) {
        throw new Error('请填写有效的' + FACETS[key] + '（最多 24 字）。');
      }
    }
    return exam;
  }
  function examTitle(values) {
    const m = makeExam(values);
    return m.year + m.location + (isGaokao(m.stage) ? '' : m.grade) + m.stage + m.subject;
  }
  function examLabels(exam) {
    return exam ? FIELDS.map(key => key === 'year' ? exam.year + '年' : exam[key]) : [];
  }
  function readState(input) {
    const p = new URLSearchParams(input);
    const page = Number(p.get('page'));
    const legacySubject = clean(p.get('category')).match(/^高中(.+)$/)?.[1] || '';
    const state = {
      page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
      q: [clean(p.get('q')), clean(p.get('tag'))].filter(Boolean).join(' ').slice(0, LIMIT),
      sort: validSort.has(p.get('sort')) ? p.get('sort') : 'newest'
    };
    for (const key of FIELDS) {
      state[key] = clean(p.get(key) || (key === 'subject' ? legacySubject : '')).slice(0, LIMIT);
    }
    return state;
  }
  function writeState(state) {
    const s = readState(new URLSearchParams(state));
    const p = new URLSearchParams();
    if (s.q) p.set('q', s.q);
    for (const key of FIELDS) if (s[key]) p.set(key, s[key]);
    if (s.sort !== 'newest') p.set('sort', s.sort);
    if (s.page > 1) p.set('page', String(s.page));
    return p.toString();
  }
  function validDate(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const d = new Date(date + 'T00:00:00Z');
    return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === date;
  }
  function readCatalog(raw) {
    if (!Array.isArray(raw)) throw new Error('资料目录的最外层必须是数组');
    const ids = new Set();
    for (const a of raw) {
      if (!a || typeof a.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.id)
        || ids.has(a.id) || typeof a.title !== 'string' || !clean(a.title)
        || typeof a.summary !== 'string' || !clean(a.summary)
        || (a.tags !== undefined && (!Array.isArray(a.tags) || a.tags.some(tag => typeof tag !== 'string' || !tag.trim())))
        || !validDate(a.dateAdded) || !safePart(a.file) || !/\.pdf$/i.test(a.file)
        || (a.page && !safePart(a.page))) throw new Error('有资料条目缺少必要字段或格式不正确');
      if (a.exam !== undefined) {
        const m = makeExam(a.exam);
        if (!FIELDS.every(key => a.exam[key] === m[key]) || a.title !== examTitle(m)) {
          throw new Error('试卷的标题或五项信息不符合命名规则');
        }
      }
      if (a.editions !== undefined) {
        if (!Array.isArray(a.editions) || a.editions.length < 2 || a.editions.length > 8
          || a.editions.some(e => !e || typeof e.label !== 'string' || !e.label.trim()
            || !safePart(e.file) || !/\.pdf$/i.test(e.file)
            || !Number.isSafeInteger(e.pages) || e.pages <= 0
            || !Number.isSafeInteger(e.bytes) || e.bytes <= 0)
          || new Set(a.editions.map(e => e.file.toLowerCase())).size !== a.editions.length
          || !a.editions.some(e => e.file === a.file)) throw new Error('资料版本的格式不正确');
      }
      ids.add(a.id);
    }
    return raw;
  }
  function filterCatalog(data, state) {
    const words = normalize(state.q).split(/\s+/).filter(Boolean);
    return data.filter((a) => {
      if (FIELDS.some(key => state[key] && a.exam?.[key] !== state[key])) return false;
      const searchable = normalize([a.title, a.category, a.summary, a.description, a.source,
        a.dateAdded, ...examLabels(a.exam), ...(a.tags || [])].join(' '));
      const compact = (value) => value.replace(/[\p{P}\p{Z}\s]/gu, '');
      const compactText = compact(searchable);
      return words.every((word) => searchable.includes(word) || (compact(word) && compactText.includes(compact(word))));
    }).sort((a, b) => {
      const recent = b.dateAdded.localeCompare(a.dateAdded);
      const alphabet = collator.compare(a.title, b.title);
      if (state.sort === 'title') return alphabet || recent || a.id.localeCompare(b.id);
      return (state.sort === 'oldest' ? -recent : recent) || alphabet || a.id.localeCompare(b.id);
    });
  }
  function paginate(items, requestedPage) {
    const total = Math.max(1, Math.ceil(items.length / PER_PAGE));
    const page = Math.min(total, Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1));
    const offset = (page - 1) * PER_PAGE;
    return {page, total, items: items.slice(offset, offset + PER_PAGE)};
  }
  const api = Object.freeze({
    FACETS, FIELDS, isGaokao, makeExam, examTitle, examLabels,
    readState, writeState, readCatalog, filterCatalog, paginate, safePart
  });
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  globalThis.BaicaiCatalog = api;
  const mode = document.body?.dataset.view;
  if (!['list','detail'].includes(mode) || (mode === 'list' && !document.querySelector('.exam-facets'))) return;

  const root = new URL('../', document.currentScript.src);
  const byId = (id) => document.getElementById(id);
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function formatTime(iso) {
    const node = el('time', null, iso);
    node.dateTime = iso;
    return node;
  }
  function factList(a, detail = false) {
    const facts = el('div', detail ? 'card-tags detail-tags' : 'card-tags');
    for (const label of examLabels(a.exam)) facts.append(el('span', null, label));
    return facts;
  }
  function toDetail(a, state) {
    const link = a.page ? new URL(a.page, root) : new URL('detail.html', root);
    if (!a.page) link.searchParams.set('id', a.id);
    const back = writeState(state);
    if (back) link.searchParams.set('from', back);
    return link.href;
  }
  function cardFor(a, state) {
    const card = el('a', 'card');
    card.href = toDetail(a, state);
    const figure = el('span', 'card-icon');
    figure.setAttribute('aria-hidden', 'true');
    figure.append(el('span', null, a.badge || a.format || 'PDF'));
    const main = el('div', 'card-main');
    const meta = el('p', 'card-meta');
    meta.append(el('span', null, '收录'), formatTime(a.dateAdded));
    main.append(meta, el('h3', null, a.title), el('p', null, a.summary), factList(a));
    card.append(figure, main, el('span', 'card-link', '查看详情'));
    return card;
  }
  function listView(data) {
    const input = byId('search'), sort = byId('sort'), results = byId('results');
    const reset = byId('reset'), counts = byId('result-count');
    const pager = byId('pagination');
    const selects = Object.fromEntries(FIELDS.map(key => [key, byId('facet-' + key)]));
    const all = Object.fromEntries(FIELDS.map(key => {
      const options = [...new Set(data.map(a => a.exam?.[key]).filter(Boolean))]
        .sort(key === 'year' ? (a,b) => Number(b) - Number(a) : collator.compare);
      for (const value of options) {
        const option = el('option', null, key === 'year' ? value + '年' : value);
        option.value = value;
        selects[key].append(option);
      }
      selects[key].addEventListener('change', e => change({[key]: e.currentTarget.value}));
      return [key, options];
    }));
    const restore = () => {
      const s = readState(location.search);
      for (const key of FIELDS) if (!all[key].includes(s[key])) s[key] = '';
      return s;
    };
    let state = restore();
    function empty(resetFilters) {
      const box = el('div', 'empty-box');
      box.append(el('h3', null, data.length ? '没有符合条件的资料' : '资料整理中'),
        el('p', null, data.length ? '可以换个关键词，或清除筛选后再试。' : '收录的资料会显示在这里。'));
      if (data.length) {
        const b = el('button', null, '清除筛选');
        b.type = 'button'; b.addEventListener('click', resetFilters); box.append(b);
      }
      return box;
    }
    function updateUrl(method) {
      const here = new URL(location.href);
      here.search = writeState(state);
      if (here.href !== location.href) history[method](null, '', here.href);
    }
    function turnPage(page) {
      state.page = page;
      updateUrl('pushState');
      render();
      counts.parentElement.focus({preventScroll: true});
      counts.parentElement.scrollIntoView({block: 'start'});
    }
    function renderPagination(page, total) {
      if (!pager) return;
      pager.hidden = total <= 1;
      pager.replaceChildren();
      if (pager.hidden) return;
      function move(label, target, disabled) {
        const button = el('button', null, label);
        button.type = 'button';
        button.disabled = disabled;
        button.addEventListener('click', () => turnPage(target));
        return button;
      }
      const position = el('span', null, '第 ' + page + ' / ' + total + ' 页');
      position.setAttribute('aria-current', 'page');
      pager.append(move('上一页', page - 1, page === 1), position,
        move('下一页', page + 1, page === total));
    }
    function render(updateInput = false) {
      const shown = filterCatalog(data, state);
      const pageView = paginate(shown, state.page);
      if (pageView.page !== state.page) {
        state.page = pageView.page;
        updateUrl('replaceState');
      }
      const count = shown.length === data.length ? '共 ' + data.length + ' 份资料'
        : '找到 ' + shown.length + ' 份 · 共 ' + data.length + ' 份资料';
      counts.textContent = count + (pageView.total > 1 ? ' · 第 ' + pageView.page + ' 页' : '');
      if (updateInput) input.value = state.q;
      sort.value = state.sort;
      reset.hidden = !(state.q || FIELDS.some(key => state[key]) || state.sort !== 'newest');
      for (const key of FIELDS) selects[key].value = state[key];
      results.replaceChildren(...(shown.length ? pageView.items.map(a => cardFor(a, state)) : [empty(clear)]));
      renderPagination(pageView.page, pageView.total);
    }
    function change(delta, updateInput = false) {
      Object.assign(state, delta, {page: 1});
      updateUrl('replaceState');
      render(updateInput);
    }
    function clear() {
      change(readState(''), true);
      input.focus({preventScroll: true});
    }
    byId('controls').hidden = false;
    byId('sort-wrap').hidden = false;
    const total = byId('collection-count');
    total.textContent = '已收录 ' + data.length + ' 份';
    total.hidden = false;
    input.addEventListener('input', (e) => change({q: e.currentTarget.value.trim().slice(0, LIMIT)}));
    sort.addEventListener('change', (e) => change({sort: e.currentTarget.value}));
    reset.addEventListener('click', clear);
    addEventListener('popstate', () => { state = restore(); render(true); });
    render(true);
  }
  function sizeNote(a) {
    const notes = [];
    if (a.pages) notes.push(a.pages + ' 页' + (a.paperSize ? ' ' + a.paperSize : ''));
    if (a.bytes) notes.push(a.bytes >= 1048576
      ? '约 ' + (a.bytes / 1048576).toFixed(1) + ' MB'
      : '约 ' + Math.ceil(a.bytes / 1024) + ' KB');
    return notes.join(' · ');
  }
  function downloadBox(version, id) {
    const box = el('div', 'download-box');
    const desc = el('div', null);
    desc.append(el('strong', null, version.label || '打印版 PDF'));
    if (sizeNote(version)) desc.append(el('p', null, sizeNote(version)));
    const fileUrl = new URL(version.file, root);
    const preview = el('a', 'button preview', '预览 PDF');
    preview.href = fileUrl.href;
    preview.target = '_blank';
    preview.rel = 'noopener';
    preview.setAttribute('aria-label', version.label ? '预览' + version.label + ' PDF（新标签页）' : '预览 PDF（新标签页）');
    const button = el('a', 'button download', '下载 PDF');
    button.href = fileUrl.href;
    button.download = version.downloadName || id + '.pdf';
    if (version.label) button.setAttribute('aria-label', '下载' + version.label + ' PDF');
    const actions = el('div', 'pdf-actions');
    actions.setAttribute('role', 'group');
    actions.setAttribute('aria-label', version.label ? version.label + ' PDF 操作' : 'PDF 操作');
    actions.append(preview, button);
    box.append(desc, actions);
    return box;
  }
  function detailView(data) {
    const a = data.find((item) => item.id === (document.body.dataset.articleId ||
      new URLSearchParams(location.search).get('id')));
    const info = byId('detail');
    if (!a) {
      info.replaceChildren(el('h1', null, '没有找到这份资料'), el('p', null, '请返回资料库核对标题或链接。'));
      return;
    }
    document.title = a.title + ' · 白菜数理';
    const meta = el('p', 'detail-meta');
    const date = el('span', null, '收录：');
    date.append(formatTime(a.dateAdded)); meta.append(date);
    if (a.editions) meta.append(el('span', null, a.editions.length + ' 个版本'));
    else if (a.pages) meta.append(el('span', null, a.pages + ' 页' + (a.paperSize ? ' ' + a.paperSize : '')));
    meta.append(el('span', null, a.format || 'PDF'));
    info.replaceChildren(el('p', 'label', a.exam ? '考试试卷' : '资料'), el('h1', null, a.title), meta, factList(a, true),
      el('h2', null, '资料简介'), el('p', null, a.description || a.summary));
    if (a.source) info.append(el('p', 'detail-source', a.source));
    if (a.editions) info.append(el('h2', null, '试卷版本'));
    for (const version of a.editions || [a]) info.append(downloadBox(version, a.id));
    info.append(el('p', 'mobile-note', '如果微信内无法预览或保存，请用右上角菜单在浏览器中打开。'));
  }
  if (mode === 'detail') {
    const from = writeState(readState(new URLSearchParams(location.search).get('from') || ''));
    const back = new URL(root.href);
    back.search = from; back.hash = 'library';
    byId('back').href = back.href;
  }
  fetch(new URL('data/catalog.json', root), {cache: 'no-cache'})
    .then((res) => {
      if (!res.ok) throw new Error('无法加载资料目录');
      return res.json();
    }).then(readCatalog)
    .then((data) => mode === 'list' ? listView(data) : detailView(data))
    .catch(() => {
      if (mode === 'list') {
        const note = byId('load-note');
        note.textContent = '搜索和筛选暂时不可用，可刷新重试，或打开上面的试卷。';
        note.hidden = false;
      } else if (!document.body.dataset.articleId) {
        byId('detail').replaceChildren(el('h1', null, '资料加载失败'), el('p', null, '请刷新重试，或返回资料库。'));
      }
    });
})();
