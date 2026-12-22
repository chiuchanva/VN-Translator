import {chooseSourceLocale,exactPathLocale} from '../unity/parsers/single-locale.js';
import {makeLocalizationDialog} from '../unity/parsers/localization.js';
import {carryLocaleDrafts,prioritizeLocaleRows,mergeDraftBackups,draftIdentity} from '../unity/parsers/locale-policy.js';
import {readUnityManifest,updateUnityManifest} from '../unity/unity-manifest.js';
import {isUnityFS} from '../unity/parsers/unityfs.js';
import {updateAddressablesCatalog} from '../unity/addressables-catalog.js';
import {isTechnicalDisplayText,isDeveloperPlaceholderText,duplicateTutorialTemplates} from '../unity/parsers/technical-text.js';
import {isNaninovelSource,parseNaninovelSource,supportedNaninovelLocale,readNaninovelProject,rebuildNaninovelBlob,migrateNaninovelDialogs,rebaseNaninovelDialogs,readLargeTextProject,readLargeTextCapture,isUnityCapture,parseUnityCapture} from '../unity/parsers/naninovel-large.js';
const largeBundleSources=new Map();
import {isRangeSource,scanBundleTextRows,makeRangeSource,writeRangeSource} from '../unity/parsers/bundle-textassets.js';
import {unityFilesFromArchive,assetLimit,isScenarioBundlePath,isRawUnityAssetPath,plausibleLoosePath} from '../unity/unity-zip.js';
import {decodeUnityText,encodeUnityText} from '../unity/parsers/text-encoding.js';
import {isOpaqueTextPath} from '../unity/parsers/structured-text.js';
import {pathLanguage} from '../unity/parsers/structured-text.js';
import {exportXUnity} from '../unity/parsers/extra-text.js';
import {chooseUnityLocalizationPaths,localizationPath} from '../unity/localization-paths.js';
import { normalizeLineEndings, restoreLineEndings, debounce, escapeHtml, clamp, yieldToMain } from './utils.js';
import { Store } from './storage.js';
import {createDraftJournal} from './draft-journal.js';
import { LANG_TO_CODE } from './languages.js';
import { translateBatchDeepSeek, translateBatchOpenAI, translateBatchDeepL, translateBatchLingva, translateBatchGoogle, translateBatchIndexTranslate } from './engines.js';
import { SlotPool, runBatches, buildSlots } from './pool.js';
import { initAiPanel, getPoolConfig, getParallel } from './aipanel.js';
import { downloadZip } from './zip.js';
import { buildMatcher, findAllInText, replaceAll, nextIndex, sortMatches } from './findreplace.js';
import { ENGINES, ENGINE_ORDER, getEngine, detectEngine, extractDialogs as extractDialogsFor, applyTranslations as applyTranslationsFor, hasPlaceholderWarning } from './registry.js';

const DEFAULT_ENGINE = 'renpy';

function fileEngine(f) {
  return (f && f.engine && ENGINES[f.engine]) ? f.engine : DEFAULT_ENGINE;
}

function extOf(name) {
  const m = /\.[^.\/\\]+$/.exec(String(name || '').toLowerCase());
  return m ? m[0] : '';
}

function isSupportedFile(name) {
  const ext = extOf(name);
  const id=ui.scriptEngineSelect.value;
  return specialized(id)?getEngine(id).exts.includes(ext)||(id==='unity'&&/^level\d+$/i.test(name)):id==='auto'?Object.values(ENGINES).some(e=>e.exts.includes(ext)):['.rpy','.json','.ks','.ast','.asb','.txt'].includes(ext);
}

const requestedEngine=document.documentElement.dataset.engine || new URLSearchParams(location.search).get('engine');
const proLayout = !!document.getElementById('helpButton');
const PROJECT_ID = ['unity','godot'].includes(requestedEngine)?'vn-'+requestedEngine:'default';
const Common = globalThis.VNTranslationCommon;
const MOBILE_MQ = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 1020px), (pointer: coarse)') : null;
const IS_MOBILE_UI = !!(MOBILE_MQ && MOBILE_MQ.matches);
const PERF = {
  overscan: IS_MOBILE_UI ? 4 : 10,
  importYieldEvery: IS_MOBILE_UI ? 1 : 3,
  translatePaintEvery: IS_MOBILE_UI ? 2 : 1,
  tmRenderLimit: IS_MOBILE_UI ? 160 : 400,
  tmYieldEvery: IS_MOBILE_UI ? 40 : 120,
  sidebarRefreshMs: IS_MOBILE_UI ? 180 : 80,
  tableSearchMs: IS_MOBILE_UI ? 220 : 120,
  saveDebounceMs: IS_MOBILE_UI ? 1600 : 800,
};

const el = (id) => document.getElementById(id);

const ui = {
  btnOpenFiles: el('btnOpenFiles'),
  btnOpenFolder: el('btnOpenFolder'),
  btnExportFile: el('btnExportFile'),
  btnExportZip: el('btnExportZip'),
  btnFind: el('btnFind'),
  btnTM: el('btnTM'),
  btnClear: el('btnClear'),
  btnReload: el('btnReload'),

  fileInput: el('fileInput'),
  folderInput: el('folderInput'),
  fileFilter: el('fileFilter'),
  fileList: el('fileList'),
  fileBadge: el('fileBadge'),

  statFiles: el('statFiles'),
  statStrings: el('statStrings'),
  statTranslated: el('statTranslated'),

  engineSelect: el('engineSelect'),
  scriptEngineSelect: el('scriptEngineSelect'),
  extractModeRow: el('extractModeRow'),
  targetLangSelect: el('targetLangSelect'),
  extractMode: el('extractMode'),
  batchSize: el('batchSize'),
  parallelBatches: el('parallelBatches'),
  btnStopTranslate: el('btnStopTranslate'),
  apiKey: el('apiKey'),
  openaiApiKey: el('openaiApiKey'),
  deepseekKeyRow: el('deepseekKeyRow'),
  openaiKeyRow: el('openaiKeyRow'),
  useTMFirst: el('useTMFirst'),
  autoSave: el('autoSave'),

  btnTranslateMissing: el('btnTranslateMissing'),
  btnTranslateSelected: el('btnTranslateSelected'),

  rowFilter: el('rowFilter'),
  tableSearch: el('tableSearch'),
  showWarnings: el('showWarnings'),

  gridBody: el('gridBody'),
  tableWrap: el('tableWrap'),
  selAll: el('selAll'),

  statusLeft: el('statusLeft'),
  statusRight: el('statusRight'),
  log: el('log'),

  modalBackdrop: el('modalBackdrop'),
  findModal: el('findModal'),
  tmModal: el('tmModal'),

  findQuery: el('findQuery'),
  replaceQuery: el('replaceQuery'),
  findCase: el('findCase'),
  findRegex: el('findRegex'),
  findScope: el('findScope'),
  findRows: el('findRows'),
  findStats: el('findStats'),
  btnFindPrev: el('btnFindPrev'),
  btnFindNext: el('btnFindNext'),
  btnReplaceOne: el('btnReplaceOne'),
  btnReplaceAll: el('btnReplaceAll'),

  tmSearch: el('tmSearch'),
  tmList: el('tmList'),
  btnTmExport: el('btnTmExport'),
  btnTmImport: el('btnTmImport'),
  btnTmClear: el('btnTmClear'),
  btnTmFillMissing: el('btnTmFillMissing'),
  tmImportInput: el('tmImportInput'),
  
  btnUndo: el('btnUndo'),
  btnRedo: el('btnRedo'),
  btnCopyOriginal: el('btnCopyOriginal'),
  btnCopyTranslate: el('btnCopyTranslate'),
};

const state = {
  project: { id: PROJECT_ID, name: 'Untitled_Project', createdAt: new Date().toISOString() },
  files: new Map(),
  activePath: null,
  activeView: [],
  activeSelected: new Set(),
  busy: false,
  importFeedback: false,
  cancel: false,
  translating: false,
  find: {
    matches: [],
    cursor: -1,
  },
  virtual: {
    rowHeight: 80,
    overscan: PERF.overscan,
    lastStart: -1,
    lastEnd: -1,
    viewIndexByRow: new Map(),
  },
  editor: {
    focusRow: -1,
    focusPrev: '',
    applying: false,
  },
  history: {
    undo: [],
    redo: [],
    limit: 5000,
  },
};

function log(msg, level = 'info') {
  const div = document.createElement('div');
  div.className = 'item ' + (level === 'warn' ? 'warn' : level === 'err' ? 'err' : '');
  div.textContent = String(msg);
  ui.log.prepend(div);
}

function syncUnityLayout(){
  if(requestedEngine!=='unity')return;
  document.body.classList.toggle('unity-has-project',!!state.activePath);
  document.body.classList.toggle('unity-import-feedback',state.importFeedback);
}
function setStatus(left, right = '') {
  syncUnityLayout();
  if (left != null) ui.statusLeft.textContent = proLayout?String(left)
    .replace('No project loaded.','Chưa mở dự án.').replace('Project loaded from local storage.','Đã mở dự án đã lưu.')
    .replace('Storage unavailable.','Không thể đọc bộ nhớ trình duyệt.').replace('Importing files…','Đang nhập tệp…')
    .replace(' — saved',' — Đã lưu').replace(' rows shown',' dòng đang hiển thị').replace('No file open.','Chưa mở tệp.')
    .replace('Cleared.','Đã xóa.').replace('Applying TM…','Đang tra bộ nhớ dịch…'):String(left);
  if (right != null) ui.statusRight.textContent = String(right);
}

function setBusy(v) {
  state.busy = !!v;
  if(requestedEngine==='unity'){
    ui.btnOpenFiles.disabled=state.busy;
    ui.btnOpenFolder.disabled=state.busy;
    ui.btnClear.disabled=state.busy;
    ui.btnReload.disabled=state.busy;
    if(el('emptyOpen'))el('emptyOpen').disabled=state.busy;
    if(el('emptyDemo'))el('emptyDemo').disabled=state.busy;
  }
  const dis = state.busy || !state.activePath;
  ui.btnTranslateMissing.disabled = dis;
  ui.btnTranslateSelected.disabled = dis;
  ui.btnExportFile.disabled = !state.activePath || state.busy;
  ui.btnExportZip.disabled = visibleFilePaths().length === 0 || state.busy;
  ui.btnTmFillMissing.disabled = !state.activePath || state.busy;
  if (ui.btnStopTranslate) ui.btnStopTranslate.style.display = state.busy && state.translating ? '' : 'none';
}

function openModal(modalEl) {
  ui.modalBackdrop.hidden = false;
  modalEl.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(modalEl) {
  modalEl.hidden = true;
  ui.modalBackdrop.hidden = true;
  document.body.style.overflow = '';
}

function isTextInputEl(x) {
  return x && (x.tagName === 'TEXTAREA' || x.tagName === 'INPUT');
}

function updateUndoRedoButtons() {
  if (ui.btnUndo) ui.btnUndo.disabled = state.history.undo.length === 0 || state.busy;
  if (ui.btnRedo) ui.btnRedo.disabled = state.history.redo.length === 0 || state.busy;
}

function pushHistory(action) {
  state.history.undo.push(action);
  if (state.history.undo.length > state.history.limit) state.history.undo.shift();
  state.history.redo.length = 0;
  updateUndoRedoButtons();
}

function getActiveFile() {
  const p = state.activePath;
  if (!p) return null;
  return state.files.get(p) || null;
}

function updateRowDOM(rowIndex) {
  const r = ui.gridBody.querySelector(`tr[data-idx="${rowIndex}"]`);
  if (!r) return;

  const f = getActiveFile();
  if (!f) return;
  const d = f.dialogs[rowIndex];
  if (!d) return;

  const ta = r.querySelector('.trInput');
  if (ta && ta.value !== String(d.translated ?? '')) ta.value = String(d.translated ?? '');

  r.classList.toggle('flagged', !!d.flagged);
  const flagBtn = r.querySelector('.flagBtn');
  if (flagBtn) flagBtn.classList.toggle('on', !!d.flagged);

  const status = r.querySelector('.metaStatus');
  if (status) {
    const warnOn = !!ui.showWarnings.checked;
    const v = String(d.translated ?? '');
    const hasTr = v.trim().length > 0;
    const warn = warnOn && invalidTranslation(d, fileEngine(f), v);

    status.className = 'metaStatus ' + (warn ? 'meta-warn' : hasTr ? 'meta-ok' : 'meta-none');
    status.textContent = warn ? 'Lỗi' : (hasTr ? 'OK' : '—');
    status.title=warn?warningReason(d,fileEngine(f),v):'';
  }
}

function applyAction(action, dir /* undo, redo */) {
  const f = state.files.get(action.path);
  if (!f) return;
  const d = f.dialogs[action.row];
  if (!d) return;

  const value = (dir === 'undo') ? action.prev : action.next;

  state.editor.applying = true;
  try {
    let countChanged = false;
    if (action.field === 'translated') {
      const prevValue = d.translated;
      d.translated = value;
      countChanged = adjustFileTranslatedCount(f, prevValue, value);
      const t = String(value ?? '').trim();
      if (t) Store.tmPut(ui.targetLangSelect.value, String(d.location ? d.quote : d.maskedQuote ?? ''), t, { source: dir }).catch(()=>{});
    } else if (action.field === 'flagged') {
      d.flagged = !!value;
    }

    if (action.path === state.activePath) {
      updateRowDOM(action.row);
      refreshActiveGridAfterMutation();
    }

    if (countChanged) scheduleRefreshSidebar();
    else updateProjectStats();
    if (ui.autoSave.checked) scheduleSaveActiveFile(action.path,[action.row]);
  } finally {
    state.editor.applying = false;
  }
}

function undo() {
  if (!state.history.undo.length || state.busy) return;
  const a = state.history.undo.pop();
  applyAction(a, 'undo');
  state.history.redo.push(a);
  updateUndoRedoButtons();
}

function redo() {
  if (!state.history.redo.length || state.busy) return;
  const a = state.history.redo.pop();
  applyAction(a, 'redo');
  state.history.undo.push(a);
  updateUndoRedoButtons();
}

async function copyToClipboard(text, count = null) {
  try {
    await navigator.clipboard.writeText(String(text ?? ''));
    const copiedCount = Number.isFinite(count) ? Math.max(0, count) : 1;
    setStatus(`Copied ${copiedCount} string${copiedCount === 1 ? '' : 's'} to clipboard.`, '');
  } catch {
    log('Clipboard copy failed (browser blocked).', 'warn');
  }
}

function getRowsForCopyActions() {
  const f = getActiveFile();
  if (!f) return [];

  const selected = Array.from(state.activeSelected.values())
    .filter((row) => Number.isInteger(row) && row >= 0 && row < f.dialogs.length)
    .sort((a, b) => a - b);
  if (selected.length) return selected;

  if (Number.isInteger(state.editor.focusRow) && state.editor.focusRow >= 0 && state.editor.focusRow < f.dialogs.length) {
    return [state.editor.focusRow];
  }

  return [];
}

function buildClipboardText(rows, picker) {
  return rows.map((row) => String(picker(row) ?? '')).join('\n');
}

async function copyOriginal() {
  const f = getActiveFile();
  if (!f) return;
  const rows = getRowsForCopyActions();
  if (!rows.length) return;
  await copyToClipboard(buildClipboardText(rows, (row) => f.dialogs[row]?.quote), rows.length);
}

async function copyTranslate() {
  const f = getActiveFile();
  if (!f) return;
  const rows = getRowsForCopyActions();
  if (!rows.length) return;
  await copyToClipboard(buildClipboardText(rows, (row) => f.dialogs[row]?.translated), rows.length);
}

function invalidTranslation(d,id,value){
  return d?.location ? getEngine(id)?.core.invalid?.(d,value) : hasPlaceholderWarning(id,value)
}
function warningReason(d,id,value){
  return getEngine(id)?.core.explainInvalid?.(d,value)||'Kiểm tra biến, tag hoặc ký tự đặc biệt.';
}
function getMetaKind(d, engineId) {
  const tr = String(d.translated ?? '');
  if (!tr.trim()) return 'empty';
  if (invalidTranslation(d, engineId || DEFAULT_ENGINE, tr)) return 'error';
  return 'ok';
}

function toggleFlag(rowIndex) {
  const f = getActiveFile();
  if (!f) return;
  const d = f.dialogs[rowIndex];
  if (!d) return;

  const prev = !!d.flagged;
  const next = !prev;
  d.flagged = next;

  pushHistory({
    path: state.activePath,
    row: rowIndex,
    field: 'flagged',
    prev,
    next,
    ts: Date.now(),
    source: 'flag',
  });

  updateRowDOM(rowIndex);
  if (ui.autoSave.checked) scheduleSaveActiveFile(f.path,[rowIndex]);
}

document.addEventListener('click', (e) => {
  const t = e.target;
  if (t && t.matches && t.matches('[data-close]')) {
    const id = t.getAttribute('data-close');
    const m = el(id);
    if (m) closeModal(m);
  }
  if (t === ui.modalBackdrop) {
    if (!ui.findModal.hidden) closeModal(ui.findModal);
    if (!ui.tmModal.hidden) closeModal(ui.tmModal);
  }
});

function hasTranslatedValue(value) {
  return String(value ?? '').trim().length > 0;
}

function visibleFilePaths(){return [...state.files].filter(([,f])=>!f.filteredOnly).map(([p])=>p)}
function getFileTotalCount(f) {
  return Number.isFinite(f?.totalCount) ? f.totalCount : Array.isArray(f?.dialogs) ? f.dialogs.length : 0;
}

function getFileTranslatedCount(f) {
  if (Number.isFinite(f?.translatedCount)) return f.translatedCount;
  if (!Array.isArray(f?.dialogs)) return 0;
  let count = 0;
  for (const d of f.dialogs) if (hasTranslatedValue(d?.translated)) count++;
  return count;
}

function syncFileMeta(f) {
  if (!f) return;
  f.totalCount = Array.isArray(f.dialogs) ? f.dialogs.length : 0;
  f.translatedCount = getFileTranslatedCount(f);
}

function adjustFileTranslatedCount(f, prevValue, nextValue) {
  if (!f) return false;
  const prevFilled = hasTranslatedValue(prevValue);
  const nextFilled = hasTranslatedValue(nextValue);
  if (prevFilled === nextFilled) return false;
  const base = Number.isFinite(f.translatedCount) ? f.translatedCount : getFileTranslatedCount(f);
  f.translatedCount = Math.max(0, base + (nextFilled ? 1 : -1));
  return true;
}

function shouldRebuildActiveView() {
  return ui.rowFilter.value !== 'all' || String(ui.tableSearch.value || '').trim().length > 0;
}

function refreshActiveGridAfterMutation() {
  if (!state.activePath) return;
  if (shouldRebuildActiveView()) {
    renderTable({ resetSel: false, resetScroll: false });
    return;
  }
  renderVirtual(true);
  updateSelAllUI();
  setStatus(`${state.activePath} — ${state.activeView.length} rows shown`, null);
}

const scheduleRefreshSidebar = debounce(() => {
  updateProjectStats();
  renderFileList();
}, PERF.sidebarRefreshMs);

function updateProjectStats() {
  let strings = 0;
  let translated = 0;
  for (const f of state.files.values()) {
    if(f.filteredOnly)continue;
    strings += getFileTotalCount(f);
    translated += getFileTranslatedCount(f);
  }
  ui.statFiles.textContent = String(visibleFilePaths().length);
  ui.statStrings.textContent = String(strings);
  ui.statTranslated.textContent = String(translated);
  ui.fileBadge.textContent = String(visibleFilePaths().length);
}

function renderFileList() {
  const filter = String(ui.fileFilter.value || '').toLowerCase().trim();
  ui.fileList.replaceChildren();
  const paths = visibleFilePaths().sort((a, b) => a.localeCompare(b));
  let shown = 0;

  for (const p of paths) {
    if (filter && !p.toLowerCase().includes(filter)) continue;
    const f = state.files.get(p);
    if (!f) continue;

    const item = document.createElement('div');
    item.className = 'file-item' + (p === state.activePath ? ' active' : '');
    item.tabIndex = 0;
    item.setAttribute('role', 'option');

    const pathEl = document.createElement('div');
    pathEl.className = 'file-path';
    pathEl.title = p;
    pathEl.textContent = p;

    const meta = document.createElement('div');
    meta.className = 'file-meta';

    const translated = getFileTranslatedCount(f);

    const pill1 = document.createElement('span');
    pill1.className = 'pill';
    pill1.textContent = proLayout?f.dialogs.length+' chuỗi':`${f.dialogs.length} strings`;

    const pill2 = document.createElement('span');
    pill2.className = 'pill';
    pill2.textContent = proLayout?translated+' đã dịch':`${translated} translated`;

    const actions = document.createElement('div');
    actions.className = 'file-actions';

    const btnDelete = document.createElement('button');
    btnDelete.type = 'button';
    btnDelete.className = 'file-delete';
    btnDelete.textContent = proLayout?'Xóa':'Delete';
    btnDelete.setAttribute('aria-label', `Delete ${p}`);
    btnDelete.title = `Delete ${p}`;
    btnDelete.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      await deleteFile(p);
    });

    actions.appendChild(btnDelete);
    meta.append(pill1, pill2, actions);
    item.append(pathEl, meta);

    item.addEventListener('click', () => openFile(p));
    item.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openFile(p);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        await deleteFile(p);
      }
    });

    ui.fileList.appendChild(item);
    shown++;
  }

  ui.fileBadge.textContent = String(shown);
}

function computeActiveView() {
  const path = state.activePath;
  if (!path) { state.activeView = []; return; }
  const f = state.files.get(path);
  if (!f) { state.activeView = []; return; }

  const filterMode = ui.rowFilter.value;
  const q = String(ui.tableSearch.value || '').trim().toLowerCase();
  const engineId = fileEngine(f);
  
  const out = [];
  for (let i = 0; i < f.dialogs.length; i++) {
    const d = f.dialogs[i];
    const hasTr = d.translated && String(d.translated).trim();
  
    if (el('group')?.value&&el('group').value!==d.location?.group)continue;
    if (el('chapter')?.value&&el('chapter').value!==d.location?.ch)continue;
    if (filterMode === 'translated' && !hasTr) continue;
    if (filterMode === 'untranslated' && hasTr) continue;
    if (filterMode === 'flag' && !d.flagged) continue;
    if (filterMode === 'error' && getMetaKind(d, engineId) !== 'error') continue;
  
    if (q) {
      const src = String(d.quote || '').toLowerCase();
      const tr = String(d.translated || '').toLowerCase();
      if (!src.includes(q) && !tr.includes(q)&&!String(d.location?.ctx||'').toLowerCase().includes(q)) continue;
    }
  
    out.push(i);
  }

  state.activeView = out;
  state.virtual.viewIndexByRow = new Map();
  for (let pos = 0; pos < out.length; pos++) state.virtual.viewIndexByRow.set(out[pos], pos);
}

function resetSelection() {
  state.activeSelected.clear();
  ui.selAll.checked = false;
  ui.selAll.indeterminate = false;
}

function makeSpacer(heightPx) {
  const tr = document.createElement('tr');
  tr.className = 'spacer';
  const td = document.createElement('td');
  td.colSpan = 5;
  td.style.height = `${Math.max(0, Math.floor(heightPx))}px`;
  tr.appendChild(td);
  return tr;
}

function renderRow(f, idx, warnOn) {
  const d = f.dialogs[idx];
  const engineId = fileEngine(f);
  const trText = d.translated ?? '';
  const hasTr = String(trText).trim().length > 0;
  const warn = warnOn && invalidTranslation(d, engineId, String(trText));

  const row = document.createElement('tr');
  row.className = 'tr-row' + (state.activeSelected.has(idx) ? ' selected' : '');
  row.classList.toggle('flagged', !!d.flagged);
  row.dataset.idx = String(idx);

  const tdSel = document.createElement('td');
  tdSel.className = 'col-sel';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.className = 'rowSel';
  cb.checked = state.activeSelected.has(idx);
  tdSel.appendChild(cb);

  const tdNo = document.createElement('td');
  tdNo.className = 'col-no';
  tdNo.textContent = String(idx + 1);

  const tdSrc = document.createElement('td');
  tdSrc.className = 'cell-src col-src';
  tdSrc.title = [d.location?.ctx,d.quote].filter(Boolean).join('\n');
  const srcBox = document.createElement('div');
  srcBox.className = 'srcText';
  srcBox.textContent = String(d.quote ?? '');
  tdSrc.appendChild(srcBox);

  const tdTr = document.createElement('td');
  tdTr.className = 'cell-tr col-tr';
  const ta = document.createElement('textarea');
  ta.setAttribute('aria-label','Bản dịch '+(idx+1));
  ta.spellcheck = false;
  ta.className = 'trInput';
  ta.value = String(trText ?? '');
  tdTr.appendChild(ta);

  const tdMeta = document.createElement('td');
  tdMeta.className = 'col-meta';

  const flagBtn = document.createElement('button');
  flagBtn.type = 'button';
  flagBtn.className = 'flagBtn' + (d.flagged ? ' on' : '');
  flagBtn.title = d.flagged ? 'Unflag' : 'Flag';
  flagBtn.textContent = 'Flag';
  flagBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    toggleFlag(idx);

    if (ui.rowFilter.value === 'flag') {
      renderTable({ resetSel: false, resetScroll: false });
    } else {
      updateRowDOM(idx);
    }
  });

  const status = document.createElement('span');
  status.className = 'metaStatus';
  status.addEventListener('click',ev=>{
    if(!status.classList.contains('meta-warn'))return;
    ev.stopPropagation();alert(warningReason(d,engineId,String(d.translated??'')));
  });
  function refreshMeta() {
    const v = String(d.translated ?? '');
    const hasTr = v.trim().length > 0;
    const warnOn2 = !!ui.showWarnings.checked || ui.rowFilter.value === 'error';
    const err = warnOn2 && invalidTranslation(d, engineId, v);

    row.classList.toggle('flagged', !!d.flagged);
    row.classList.toggle('is-error', !!err);

    flagBtn.classList.toggle('on', !!d.flagged);
    flagBtn.title = d.flagged ? 'Unflag' : 'Flag';

    status.className = 'metaStatus ' + (err ? 'meta-warn' : hasTr ? 'meta-ok' : 'meta-none');
    status.textContent = err ? 'Lỗi' : (hasTr ? 'OK' : '—');
    status.title=err?warningReason(d,engineId,v):'';
  }

  tdMeta.append(flagBtn, status);
  refreshMeta();

  row.append(tdSel, tdNo, tdSrc, tdTr, tdMeta);

  cb.addEventListener('change', () => {
    if (cb.checked) state.activeSelected.add(idx);
    else state.activeSelected.delete(idx);
    row.classList.toggle('selected', cb.checked);
    updateSelAllUI();
  });

  row.addEventListener('click', (ev) => {
    if (ev.target?.closest?.('textarea,input,button')) return;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change'));
  });

  ta.addEventListener('focus', () => {
    row.classList.add('selected');
    state.editor.focusRow = idx;
    state.editor.focusPrev = ta.value; 
  });
  
  ta.addEventListener('blur', () => {
    row.classList.toggle('selected', cb.checked);
  
    if (state.editor.applying) return;
  
    const prev = String(state.editor.focusPrev ?? '');
    const next = String(ta.value ?? '');
    if (prev !== next) {
      pushHistory({
        path: state.activePath,
        row: idx,
        field: 'translated',
        prev,
        next,
        ts: Date.now(),
        source: 'manual',
      });
      state.editor.focusPrev = next;
      updateUndoRedoButtons();
    }
  });
  
  ta.addEventListener('input', () => {
    const v = ta.value;
    const prevValue = d.translated;
    d.translated = v;
    const countChanged = adjustFileTranslatedCount(f, prevValue, v);
  
    if (ui.autoSave.checked) scheduleSaveActiveFile(f.path,[idx]);
    scheduleUpdateTM(idx, v, f.path);
  
  
    if (countChanged) scheduleRefreshSidebar();
    else updateProjectStats();
    refreshMeta();
    updateSelAllUI();
  });

  return row;
}

function renderVirtual(force = false) {
  const path = state.activePath;
  if (!path) return;
  const f = state.files.get(path);
  if (!f) return;
  const total = state.activeView.length;

  const wrap = ui.tableWrap;
  const rowH = state.virtual.rowHeight;
  const overscan = state.virtual.overscan;
  const top = wrap.scrollTop;
  const vh = wrap.clientHeight || 1;
  const start = Math.max(0, Math.floor(top / rowH) - overscan);
  const end = Math.min(total, Math.ceil((top + vh) / rowH) + overscan);

  if (!force && start === state.virtual.lastStart && end === state.virtual.lastEnd) return;
  state.virtual.lastStart = start;
  state.virtual.lastEnd = end;

  const warnOn = !!ui.showWarnings.checked;
  const frag = document.createDocumentFragment();

  if (start > 0) frag.appendChild(makeSpacer(start * rowH));

  for (let pos = start; pos < end; pos++) {
    const idx = state.activeView[pos];
    frag.appendChild(renderRow(f, idx, warnOn));
  }

  if (end < total) frag.appendChild(makeSpacer((total - end) * rowH));

  ui.gridBody.replaceChildren(frag);
}

function renderTable({ resetSel = true, resetScroll = true } = {}) {
  if (resetSel) resetSelection();
  computeActiveView();
  state.virtual.lastStart = -1;
  state.virtual.lastEnd = -1;

  if (resetScroll && ui.tableWrap) ui.tableWrap.scrollTop = 0;
  renderVirtual(true);
  
  updateSelAllUI();

  const path = state.activePath;
  if (!path) return;
  const count = state.activeView.length;
  setStatus(`${path} — ${count} rows shown`, '');
}

{
  let raf = 0;
  ui.tableWrap.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      renderVirtual(false);
    });
  }, { passive: true });

  window.addEventListener('resize', debounce(() => {
    state.virtual.lastStart = -1;
    state.virtual.lastEnd = -1;
    renderVirtual(true);
    updateSelAllUI();
  }, 100));
}

function updateSelAllUI() {
  const total = state.activeView.length;
  if (!total) {
    ui.selAll.checked = false;
    ui.selAll.indeterminate = false;
    return;
  }

  let inView = 0;
  for (const idx of state.activeView) if (state.activeSelected.has(idx)) inView++;

  ui.selAll.checked = inView === total;
  ui.selAll.indeterminate = inView > 0 && inView < total;
}

ui.selAll.addEventListener('change', () => {
  const v = ui.selAll.checked;

  if (!state.activePath) return;

  if (v) {
    for (const idx of state.activeView) state.activeSelected.add(idx);
  } else {
    for (const idx of state.activeView) state.activeSelected.delete(idx);
  }

  updateSelAllUI();
  renderVirtual(true);
});

const pendingSaves=new Map(),saveChains=new Map();
let draftJournal;try{draftJournal=createDraftJournal(PROJECT_ID,localStorage)}catch{}
function scheduleSaveActiveFile(p=state.activePath,indices=[]){
  if(!p)return;
  if(indices.length&&draftJournal&&!draftJournal.record(p,state.files.get(p)?.dialogs||[],indices)){
    // Journal quota is not a reason to discard edits. Start durable save now.
    log('Không ghi được bản nháp tạm, đang lưu trực tiếp.','warn');savePending(p);return;
  }
  clearTimeout(pendingSaves.get(p));
  pendingSaves.set(p,setTimeout(()=>savePending(p),PERF.saveDebounceMs));
}
async function flushSaves(){await Promise.all([...pendingSaves.keys()].map(savePending));await Promise.allSettled([...saveChains.values()])}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushSaves()});
window.addEventListener('pagehide',()=>flushSaves());
async function savePending(p){
  clearTimeout(pendingSaves.get(p));pendingSaves.delete(p);
  if (!p) return;
  const f = state.files.get(p);
  if (!f) return;

  const payload = {
    path: f.path,
    source: f.source,
    eol: f.eol,
    engine: fileEngine(f),
    localePolicy:f.localePolicy||0,jsonSafety:f.jsonSafety||0,filteredOnly:!!f.filteredOnly,encoding:f.encoding||'utf-8',
    ...(f.localeBackup?.length?{localeBackup:f.localeBackup}:{}),
    dialogs: f.dialogs.map(d => ({ ...d, translated: d.translated ?? null, flagged: !!d.flagged })),
  };

  const journalRows=new Map();
  for(const d of [...payload.dialogs,...(payload.localeBackup||[])]){
    const id=draftIdentity(d),values=journalRows.get(id)||new Set();
    values.add(JSON.stringify([d.translated??null,!!d.flagged]));journalRows.set(id,values);
  }
  const journalEntries=draftJournal?.read().filter(x=>x.path===p&&journalRows.get(x.id)?.has(JSON.stringify([x.row.translated??null,!!x.row.flagged])))||[];
  const task=(saveChains.get(p)||Promise.resolve()).catch(()=>{}).then(async()=>{
    try {
      await Store.saveFile(PROJECT_ID, f.path, payload);
      draftJournal?.acknowledge(journalEntries);
      if(!state.busy)setStatus(`${f.path} — saved`, '');
    } catch(e){
      log('Save failed: '+(e?.message||e),'err');
      setStatus('Chưa lưu được; hãy giữ trang hoặc tải sao lưu tiến độ trong Guide / API.','');
    }
  });
  saveChains.set(p,task);
  await task;
  if(saveChains.get(p)===task)saveChains.delete(p);
}

const scheduleUpdateTM = debounce(async (idx, value, p) => {
  if (!p) return;
  const f = state.files.get(p);
  if (!f) return;
  const d = f.dialogs[idx];
  const target = ui.targetLangSelect.value;
  const t = String(value ?? '').trim();
  if (!t||!d||(d.location&&invalidTranslation(d,fileEngine(f),t))) return;

  try {
    await Store.tmPut(target, String(d.location ? d.quote : d.maskedQuote ?? ''), t, { source: 'manual' });
  } catch (e) {
  }
}, 600);

async function hydrateFromStorage() {
  try {
    await flushSaves();
    const { project, files } = await Store.loadProject(PROJECT_ID);
    if (project) state.project = project;
    const recovered=[];
    for (const f of files) {
      const original=Array.isArray(f.dialogs)?f.dialogs:[];
      const pending=draftJournal?.restore(f.path,original,f.localeBackup||[]);
      const savedDialogs=pending?.dialogs||original;
      if(pending?.entries.length)recovered.push(f.path);
      const engine=(f.engine&&ENGINES[f.engine])?f.engine:detectEngine(f.path,String(f.source??''));
      let dialogs=isNaninovelSource(f.source)?migrateNaninovelDialogs(savedDialogs,!supportedNaninovelLocale(parseNaninovelSource(f.source))):savedDialogs;
      let backup=pending?.backup||f.localeBackup||[],policy=f.localePolicy||0,jsonSafety=f.jsonSafety||0;
      if(isNaninovelSource(f.source))backup=mergeDraftBackups(backup,savedDialogs.filter((d,i)=>d.translated!==dialogs[i]?.translated));
      if(engine==='unity'&&isNaninovelSource(f.source)&&parseNaninovelSource(f.source).schema==='generic-text-ui'){
       const isTemplate=d=>d.location?.node==='resources.assets'&&d.location?.path==='UnityEngine.UI.Text'&&/^(?:message|title|new text|sample text|all your base are belong to us)$/i.test(d.quote.trim());
       backup=mergeDraftBackups(backup,dialogs.filter(isTemplate));dialogs=dialogs.filter(d=>!isTemplate(d));
      }

      if(engine==='unity'&&policy!==2&&!isNaninovelSource(f.source)){
       try{
        const input=f.source instanceof Uint8Array?f.source:String(f.source??'');
        if(input instanceof Uint8Array&&input.length>32*1024*1024){
         // Avoid forcing a second giant binary allocation on a phone.
         throw Error('Mở lại tệp gốc để áp dụng bộ lọc mới.');
        }
        const fresh=isUnityCapture(input)?prioritizeLocaleRows(parseUnityCapture(input).rows).map(makeLocalizationDialog):extractDialogsFor('unity',input,f.path);
        const migrated=carryLocaleDrafts(savedDialogs,fresh,backup);dialogs=migrated.dialogs;backup=migrated.excluded;policy=2;
       }catch(e){log(f.path+' — '+e.message,'err');}
      }
      if(engine==='unity'&&!jsonSafety&&typeof f.source==='string'&&!isNaninovelSource(f.source)&&!isUnityCapture(f.source)&&savedDialogs.some(d=>d.location?.q==='json')){
       try{const migrated=carryLocaleDrafts(dialogs,extractDialogsFor('unity',f.source,f.path),backup);dialogs=migrated.dialogs;backup=migrated.excluded;jsonSafety=1;}catch(e){log(f.path+' — '+e.message,'warn')}
      }
      if(engine==='unity'){
       const templates=duplicateTutorialTemplates(dialogs),isExcluded=d=>isTechnicalDisplayText(d.quote)||isDeveloperPlaceholderText(d.quote)||templates.has(d);backup=mergeDraftBackups(backup,dialogs.filter(isExcluded));dialogs=dialogs.filter(d=>!isExcluded(d));
      }
      state.files.set(f.path, {
        path:f.path,source:f.source instanceof Uint8Array?f.source:String(f.source??''),eol:f.eol||'\n',encoding:f.encoding||'utf-8',engine,
        dialogs:dialogs.map(x=>({...x})),localePolicy:policy,jsonSafety,localeBackup:backup,filteredOnly:!!f.filteredOnly
      });
    }
    for(const p of recovered)await savePending(p);
    updateProjectStats();
    renderFileList();

    if (visibleFilePaths().length > 0 && (!state.activePath||state.files.get(state.activePath)?.filteredOnly)) {
      openFile(visibleFilePaths().includes(state.project.lastPath)?state.project.lastPath:visibleFilePaths().sort()[0]);
    }

    enableActions();
    updateUndoRedoButtons();
    setStatus(visibleFilePaths().length ? 'Project loaded from local storage.' : 'No project loaded.', '');
  } catch (e) {
    setStatus('Storage unavailable.', '');
  }
}

function applyExtractMode(engineId) {
  const eng = getEngine(engineId || DEFAULT_ENGINE);
  if (eng && eng.supportsExtractMode && typeof eng.core.setMode === 'function') {
    eng.core.setMode(ui.extractMode.value);
  }
}

function resolveImportEngine(fileName, text) {
  const picked = ui.scriptEngineSelect ? ui.scriptEngineSelect.value : 'auto';
  if (picked && picked !== 'auto') return picked;
  return detectEngine(fileName, text);
}

function splitNameExt(name) {
  const i = name.lastIndexOf('.');
  if (i <= 0) return { base: name, ext: '' };
  return { base: name.slice(0, i), ext: name.slice(i) };
}

function uniquePath(rawPath) {
  const norm = String(rawPath || '').replaceAll('\\', '/');
  if (!state.files.has(norm)) return norm;

  const parts = norm.split('/');
  const filename = parts.pop() || 'file.txt';
  const { base, ext } = splitNameExt(filename);

  let k = 2;
  while (state.files.has([...parts, `${base} (${k})${ext}`].join('/'))) k++;
  return [...parts, `${base} (${k})${ext}`].join('/');
}

async function importFiles(fileList) {
  const engineSelected=ui.scriptEngineSelect.value;
  if(engineSelected==='unity'&&fileList?.length){state.importFeedback=true;syncUnityLayout();}
  const sourceMode=el('unitySourceLanguage')?.value||'auto';
  const folderMode=['unity','auto'].includes(engineSelected)&&Array.from(fileList||[]).some(f=>f?.webkitRelativePath);const introduced=new Set();
  let items=Array.from(fileList||[]).filter(f=>f&&(isSupportedFile(f.name)||['unity','auto'].includes(engineSelected)&&(isScenarioBundlePath(f.webkitRelativePath||f.name)||isRawUnityAssetPath(f.webkitRelativePath||f.name))));
  try{
   if(['unity','auto'].includes(engineSelected)){
    const folderPaths=items.filter(f=>f.webkitRelativePath).map(f=>f.webkitRelativePath);
    const enFolder=folderPaths.some(p=>pathLanguage(p)==='en'&&plausibleLoosePath(p));
    items=items.filter(f=>!f.webkitRelativePath||(pathLanguage(f.webkitRelativePath)!=='other'||!!exactPathLocale(f.webkitRelativePath))&&(!enFolder||pathLanguage(f.webkitRelativePath)!=='ja'));
    const localization=chooseUnityLocalizationPaths(folderPaths,{bareLocale:true});
    if(localization.length){
     const selected=new Set([...localization,...folderPaths.filter(p=>plausibleLoosePath(p)||isScenarioBundlePath(p)||/(?:^|\/)aa\/catalog\.bin$/i.test(p)||(/(?:^|\/)data\.unity3d$/i.test(p)||isRawUnityAssetPath(p)))]);
     items=items.filter(f=>!f.webkitRelativePath||selected.has(f.webkitRelativePath));
    }else if(folderPaths.some(plausibleLoosePath)){
     items=items.filter(f=>!f.webkitRelativePath||plausibleLoosePath(f.webkitRelativePath)||isScenarioBundlePath(f.webkitRelativePath)||/(?:^|\/)aa\/catalog\.bin$/i.test(f.webkitRelativePath)||(/\/data\.unity3d$/i.test(f.webkitRelativePath)||isRawUnityAssetPath(f.webkitRelativePath)));
    }else if(folderPaths.some(isScenarioBundlePath)){
     items=items.filter(f=>!f.webkitRelativePath||isScenarioBundlePath(f.webkitRelativePath)||/(?:^|\/)aa\/catalog\.bin$/i.test(f.webkitRelativePath)||(/(?:^|\/)data\.unity3d$/i.test(f.webkitRelativePath)||isRawUnityAssetPath(f.webkitRelativePath))||/(?:^|\/)content-manifest\.json$/i.test(f.webkitRelativePath));
    }else items=items.filter(f=>!f.webkitRelativePath||(/\.assets$/i.test(f.name)?isRawUnityAssetPath(f.webkitRelativePath):!/^(RuntimeInitializeOnLoads|ScriptingAssemblies|catalog|settings)\.json$|\.(?:zip|apk)$/i.test(f.name)));
   }
  }catch(e){alert(e.message);return}
  if(!items.length){const msg='Chưa có tệp đúng định dạng của engine.';setStatus(msg,'');alert(msg);return}
  setBusy(true);setStatus('Importing files…','');
  const unityImport=engineSelected==='unity';
  let fileIndex=0;
  const progress=async(message)=>{
    if(!unityImport)return;
    setStatus(message, fileIndex+'/'+items.length);
    await yieldToMain();
  };
  let imported=0,lastAdded,reattached=false,skippedUnity=0;
  const issues=[],scans=[];
  const scanNotice=el('assetScanNotice');if(scanNotice){scanNotice.hidden=true;scanNotice.textContent='';}
  function issue(name,error){issues.push(name+' · '+error.message);log(issues.at(-1),'err')}
  async function importEntry(rawPath,normalized,eol='\n',exact=false,forcedEngine=null,encoding='utf-8'){
   const existing=exact?state.files.get(rawPath):null;
   const same=existing&&(existing.source===normalized||existing.source instanceof Uint8Array&&normalized instanceof Uint8Array&&existing.source.length===normalized.length&&existing.source.every((x,i)=>x===normalized[i]));
   if(existing&&!same)throw Error('Đã có tệp khác cùng đường dẫn. Hãy xuất tiến độ trước khi xóa và nhập lại.');
   const path=exact?rawPath:uniquePath(rawPath);
   const engineId=forcedEngine||resolveImportEngine(path,normalized);
   applyExtractMode(engineId);
   let dialogs=extractDialogsFor(engineId,normalized,path);
   if(engineId==='unity'&&sourceMode==='en'){
    dialogs=dialogs.filter(d=>d.location?.lang==='en');
    if(!dialogs.length&&folderMode){skippedUnity++;return;}
    if(!dialogs.length)throw Error('Không tìm thấy text English. Nếu game chỉ có ngôn ngữ khác, chọn Auto rồi mở lại.');
   }
   if(specialized(engineId)){
    if(!dialogs.length){
     if(engineId==='unity'&&normalized instanceof Uint8Array){
      scans.push(path.split('/').pop()+' — Không tìm thấy văn bản cần dịch. Hãy mở ZIP/APK game hoặc thư mục Localization/english.');
      log(scans.at(-1));
      return;
     }
     throw Error('Không tìm thấy văn bản phù hợp. Kiểm tra cột hoặc trường hiển thị.');
    }
    lastAdded=path;
   }
   if(same&&engineId==='unity'){
    const migrated=carryLocaleDrafts(existing.dialogs,dialogs,existing.localeBackup||[]);
    existing.dialogs=migrated.dialogs;existing.localeBackup=migrated.excluded;existing.localePolicy=2;existing.jsonSafety=1;existing.encoding=encoding;
    existing.totalCount=undefined;existing.translatedCount=undefined;syncFileMeta(existing);lastAdded=path;reattached=true;
    state.history.undo=[];state.history.redo=[];state.activeSelected.clear();
    if(ui.autoSave.checked)await savePending(path);return;
   }
   const fileState={path,source:normalized,eol,encoding,engine:engineId,dialogs,localePolicy:engineId==='unity'?2:0,jsonSafety:engineId==='unity'?1:0};
   syncFileMeta(fileState);state.files.set(path,fileState);imported++;introduced.add(path);
   if(ui.autoSave.checked&&!folderMode){
    try{await Store.saveFile(PROJECT_ID,path,{path,source:normalized,eol,encoding,engine:engineId,localePolicy:fileState.localePolicy,jsonSafety:fileState.jsonSafety,dialogs:dialogs.map(d=>({...d,translated:d.translated??null,flagged:!!d.flagged}))})}
    catch{issues.push(path+' · Đã mở nhưng không lưu được. Hãy xuất trước khi rời trang.')}
   }
   if(imported%PERF.importYieldEvery===0)await yieldToMain();
  }
  async function importLarge(path,source,blob){
   const fresh=parseNaninovelSource(source);
   if(sourceMode==='en'&&fresh.targetLocale!=='en')throw Error('Chỉ lấy English: không tìm thấy tiếng Anh trong bảng đã nhận diện. Chọn Auto nếu muốn dịch ngôn ngữ gốc.');
   const existing=[...state.files].find(([,f])=>{if(!isNaninovelSource(f.source))return false;const p=parseNaninovelSource(f.source);return p.resourcesMetadataSHA256===fresh.resourcesMetadataSHA256&&p.bundleSize===fresh.bundleSize;});
   if(existing)path=existing[0];else path=uniquePath(path);
   const old=state.files.get(path);
   if(!fresh.rows.length&&fresh.excludedDebug){
    // Old projects may contain the developer UI labels. Preserve any edits
    // as a draft backup but remove them from the translation/export list.
    if(old){
     old.localeBackup=mergeDraftBackups(old.localeBackup,old.dialogs);
     old.dialogs=[];old.source=source;old.filteredOnly=true;old.localePolicy=2;
     syncFileMeta(old);largeBundleSources.delete(path);
     if(state.activePath===path){state.activePath=null;ui.gridBody.replaceChildren();resetSelection()}
     if(lastAdded===path)lastAdded=null;
     state.history.undo=[];state.history.redo=[];
     if(ui.autoSave.checked)await savePending(path);
    }
    scans.push('data.unity3d: đã bỏ giao diện kiểm thử/debug của Unity và plugin, không phải thoại game.');
    return;
   }
   if(old){
    const previous=parseNaninovelSource(old.source);
    if(old.filteredOnly||previous.excludedDebug!==fresh.excludedDebug||old.localePolicy!==2||!supportedNaninovelLocale(previous)||(previous.schema||'naninovel')!==(fresh.schema||'naninovel')||previous.rows.length!==fresh.rows.length){
     const freshDialogs=extractDialogsFor('unity',source,path);
     const legacy=!supportedNaninovelLocale(previous);
     const oldDialogs=legacy?migrateNaninovelDialogs(old.dialogs,true):old.dialogs;
     const archive=mergeDraftBackups(old.localeBackup,old.dialogs.filter((d,i)=>d.translated!==oldDialogs[i]?.translated));
     const migrated=carryLocaleDrafts(oldDialogs,freshDialogs,archive);
     old.dialogs=migrated.dialogs;old.localeBackup=migrated.excluded;old.source=source;old.localePolicy=2;old.filteredOnly=false;
     old.totalCount=undefined;old.translatedCount=undefined;syncFileMeta(old);
     state.history.undo=[];state.history.redo=[];state.activeSelected.clear();state.editor.focusRow=null;
     if(ui.autoSave.checked)await savePending(path);
    }
    largeBundleSources.set(path,blob);lastAdded=path;reattached=true;
   }else{await importEntry(path,source,'\n',true,'unity');largeBundleSources.set(path,blob)}
   if(fresh.schema==='generic-text-ui'&&fresh.objects.length&&fresh.objects.every(o=>o.kind==='ui'))scans.push('Tệp này chỉ tìm được chữ giao diện, chưa xác nhận có thoại. Mở APK/ZIP hoặc thư mục game đầy đủ để quét thêm tài nguyên.');
   scans.push('Đã nhận diện '+(new Intl.DisplayNames(['en'],{type:'language'}).of(fresh.targetLocale))+'. Ô bản dịch để trống khi nhập mới; không lấy bản Việt có sẵn.');
  }
  const decode=bytes=>{
   const result=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
   if(result.includes('\0'))throw Error('Tệp nhị phân. Hãy chọn dữ liệu UTF-8 đã trích xuất.');
   return result;
  };
  try{
   await flushSaves();
   await progress('Đang chuẩn bị quét tệp Unity…');
   for(const file of items){
    fileIndex++;
    try{
     await progress('Đang đọc '+file.name+'…');
     const rawPath=file.webkitRelativePath||file.name;
     if(/\.(zip|apk|rar)$/i.test(file.name)){
      setStatus('Đang tìm thư mục Localization hoặc gói kịch bản Unity…','');
      const entries=await unityFilesFromArchive(file,progress);
      if(entries.scanReport)scans.push(entries.scanReport);
      for(const entry of entries){
       await progress('Đang nhập text từ '+entry.path.split('/').at(-1)+'…');
       try{if(entry.kind==='naninovel'||entry.kind==='filtered')await importLarge(entry.path,entry.virtualSource,entry.bundleBlob);
       else if(entry.kind==='range'){await importEntry(entry.path,entry.virtualSource,'\n',true,'unity');largeBundleSources.set(entry.path,entry.bundleBlob);scans.push('Đã đọc TypeTree/bảng chữ trong gói lớn theo từng phần. Mở lại tệp gốc nếu cần xuất sau khi tải lại trang.');}
       else if(entry.kind==='capture'){await importEntry(entry.path,entry.virtualSource,'\n',false,'unity');scans.push('Đã tìm thấy TextAsset để xuất từ điển XUnity. Không sửa APK trực tiếp; cần XUnity.AutoTranslator tương thích.');}
       else if(entry.kind==='manifest')state.project.unityManifest=readUnityManifest(entry.path,decode(entry.bytes));
       else if(entry.kind==='addressablesCatalog')state.project.addressablesCatalog={path:entry.path,bytes:entry.bytes};
       else if(['assets','bundle'].includes(entry.kind))await importEntry(entry.path,entry.bytes,'\n',true,'unity');
       else {const t=decodeUnityText(entry.bytes);await importEntry(entry.path,t.text,'\n',true,'unity',t.encoding)}}
       catch(e){issue(entry.path,e)}
      }
     }else if(/(?:^|\/)aa\/catalog\.bin$/i.test(rawPath)&&file.size<=4*1024*1024){
      state.project.addressablesCatalog={path:rawPath,bytes:new Uint8Array(await file.arrayBuffer())};
     }else if(/\.unity3d$/i.test(file.name)&&(/^(?:data)\.unity3d$/i.test(file.name)||file.size>64*1024*1024)){
      try{await importLarge(rawPath,await readNaninovelProject(file),file)}catch(error){if(String(error.message).startsWith('Chỉ lấy English:'))throw error;try{const direct=await readLargeTextProject(file);await importLarge(rawPath,direct,file);
        const info=parseNaninovelSource(direct);
        if(info.objects.every(o=>o.kind==='ui'))try{await importEntry('Unity_TextAssets_XUnity.txt',await readLargeTextCapture(file),'\n',false,'unity');scans.push('Có thêm TextAsset để xuất từ điển XUnity, không sửa APK trực tiếp.')}catch{}
      }catch(directError){if(String(directError.message).startsWith('Chỉ lấy English:'))throw directError;
       let range=null;try{range=await makeRangeSource(file,await scanBundleTextRows(file),rawPath)}catch{}
       if(range){await importEntry(rawPath,range,'\n',true,'unity');largeBundleSources.set(rawPath,file);}
       else try{await importEntry('Unity_TextAssets_XUnity.txt',await readLargeTextCapture(file),'\n',false,'unity');scans.push('Chỉ xuất từ điển XUnity; không sửa APK trực tiếp.')}catch(e){if(file.size>assetLimit)throw e;await importEntry(rawPath,new Uint8Array(await file.arrayBuffer()),'\n',true,'unity')}
      }}
     }else if(/\.(?:assets|bin|bundle|unity3d|ab|assetbundle)$/i.test(file.name)||/^level\d+$/i.test(file.name)||['unity','auto'].includes(engineSelected)&&(isScenarioBundlePath(rawPath)||isRawUnityAssetPath(rawPath))){
      if(file.size>assetLimit)throw Error('Gói Unity quá lớn. Hãy chọn gói văn bản nhỏ hơn.');
      const head=new Uint8Array(await file.slice(0,8).arrayBuffer());
      if(isUnityFS(head)){
       let report;try{report=await scanBundleTextRows(file)}catch{}
       if(report&&(report.rawSize>64*1024*1024||file.size>64*1024*1024)){
        const source=await makeRangeSource(file,report,rawPath);
        if(!source)throw Error('Gói lớn chưa có trường text đã xác minh để xuất.');
        await importEntry(rawPath,source,'\n',true,'unity');largeBundleSources.set(rawPath,file);continue;
       }
      }
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(isOpaqueTextPath(rawPath)&&!isUnityFS(bytes)){const t=decodeUnityText(bytes);await importEntry(rawPath,t.text,'\n',true,'unity',t.encoding)}
      else await importEntry(rawPath,bytes,'\n',true,'unity');
     }else if(['unity','auto'].includes(engineSelected)&&/(?:^|\/)content-manifest\.json$/i.test(rawPath)){
      state.project.unityManifest=readUnityManifest(rawPath,decode(await file.arrayBuffer()));
     }else{
      const strict=specialized(engineSelected)||/\.(?:tscn|tres|po|csv|tsv|asset|unity|prefab|ya?ml)$/i.test(file.name);
      let decoded=null,text;
      if(engineSelected==='unity'){
       // Some .bytes/.dat files are disguised UnityFS bundles rather than text.
       const bytes=new Uint8Array(await file.arrayBuffer());
       if(isOpaqueTextPath(rawPath)&&isUnityFS(bytes)){await importEntry(rawPath,bytes,'\n',true,'unity');continue}
       decoded=decodeUnityText(bytes);text=decoded.text;
      }else text=strict?decode(await file.arrayBuffer()):await file.text();
      const {text:normalized,eol}=strict?{text,eol:'\n'}:normalizeLineEndings(text);
      const loc=['unity','auto'].includes(engineSelected)&&localizationPath(rawPath,{bareLocale:true});
      await importEntry(rawPath,normalized,eol,!!loc,loc?'unity':null,decoded?.encoding||'utf-8');
     }
    }catch(e){issue(file.name,e)}
   }
   if(folderMode){
    const languages=[...introduced].flatMap(p=>{const f=state.files.get(p);return f?.engine==='unity'?[...new Set(f.dialogs.map(d=>d.location?.lang))]:[]});
    const chosen=chooseSourceLocale(languages),hasEnglish=chosen==='en';
    if(languages.length&&!chosen)scans.push('Thư mục có nhiều ngôn ngữ, không thấy English/Japanese; chọn thư mục ngôn ngữ cụ thể.');
    if(languages.length)for(const p of [...introduced]){
     const f=state.files.get(p);if(f?.engine!=='unity'||chosen&&f.dialogs.some(d=>d.location?.lang===chosen))continue;
     state.files.delete(p);largeBundleSources.delete(p);introduced.delete(p);imported--;if(lastAdded===p)lastAdded=[...introduced].at(-1);
    }
    if(ui.autoSave.checked)for(const p of introduced)await savePending(p);
    if(hasEnglish)scans.push('Thư mục có English: đã bỏ các tệp Nhật và ngôn ngữ khác.');
   }
   await progress('Đang cập nhật danh sách text…');
   try{await Store.saveProject(state.project)}catch{issues.push('Không ghi được tiến độ vào bộ nhớ trình duyệt.')}
   updateProjectStats();renderFileList();
   if(lastAdded)openFile(lastAdded);
   else if(!state.activePath&&visibleFilePaths().length)openFile(visibleFilePaths().sort()[0]);
   if(skippedUnity)scans.push('Bỏ qua '+skippedUnity+' tệp không có English.');
   if(scans.length&&scanNotice){scanNotice.textContent=scans.join('\n');scanNotice.hidden=false;}
   if(issues.length){
     if(unityImport&&scanNotice){scanNotice.textContent=[...scans,...issues.slice(0,5),...(issues.length>5?['… '+(issues.length-5)+' lỗi khác. Xem nhật ký.']:[])].join('\n');scanNotice.hidden=false;}
     else alert(issues.slice(0,5).join('\n')+(issues.length>5?'\n… '+(issues.length-5)+' lỗi khác. Xem nhật ký.':''));
   }
   if(unityImport){
     if(reattached&&!imported)setStatus('Đã nối lại tệp gốc, có thể xuất dữ liệu.','');
     else if(imported){const count=[...introduced].reduce((n,p)=>n+(state.files.get(p)?.dialogs.length||0),0);setStatus('Đã nhập '+imported+' tệp · '+count.toLocaleString('vi-VN')+' dòng'+(issues.length?' · Có cảnh báo':''),'');}
     else setStatus(issues.length?'Không nhập được text. Xem thông báo trong PROJECT.':'Không tìm thấy text cần dịch. Xem PROJECT.','');
     enableActions();
     return;
   }
   if(reattached&&!imported)setStatus('Đã nối lại tệp gốc, có thể xuất data.unity3d.','');
   else if(scans.length&&!imported)setStatus('Đã đọc assets hợp lệ; không có bảng cần dịch. Mở ZIP/APK hoặc Localization.','');
   else setStatus(el('goEditor')?'Đã nhập '+imported+' tệp.':`Imported ${imported} file(s).`,'');
  }finally{setBusy(false)}
}

async function deleteFile(path, { askConfirm = true } = {}) {
  const normalizedPath = String(path || '');
  if (!normalizedPath || !state.files.has(normalizedPath)) return;
  if (askConfirm && !confirm(proLayout?'Xóa '+normalizedPath+' khỏi dự án?':`Delete ${normalizedPath}?`)) return;

  const wasActive = normalizedPath === state.activePath;
  const remainingPaths = visibleFilePaths()
    .filter((p) => p !== normalizedPath)
    .sort((a, b) => a.localeCompare(b));

  setBusy(true);
  try {
    state.activeSelected.clear();
    clearTimeout(pendingSaves.get(normalizedPath));pendingSaves.delete(normalizedPath);
    await saveChains.get(normalizedPath);
    state.files.delete(normalizedPath);largeBundleSources.delete(normalizedPath);
    try {
      await Store.deleteFile(PROJECT_ID, normalizedPath);draftJournal?.clearPath(normalizedPath);
      await Store.saveProject(state.project);
    } catch {}

    if (wasActive) {
      state.activePath = remainingPaths[0] || null;
    }

    updateProjectStats();
    renderFileList();

    if (state.activePath) {
      openFile(state.activePath);
    } else {
      ui.gridBody.innerHTML = '';
      setStatus('No file open.', '');
    }

    enableActions();
    updateUndoRedoButtons();
    setStatus(`Deleted ${normalizedPath}.`, '');
  } finally {
    setBusy(false);
  }
}

function openFile(path) {
  if(state.files.get(path)?.filteredOnly)return;
  state.activePath = path;
  if(proLayout&&ui.autoSave.checked){state.project.lastPath=path;Store.saveProject(state.project).catch(()=>{})}
  const dialogs=state.files.get(path)?.dialogs||[];
  if(el('chapter')){
    const group=el('group'),chap=el('chapter');
    const groups=[...new Set(dialogs.map(d=>d.location?.group).filter(Boolean))];
    group.replaceChildren(new Option('Tất cả nội dung',''),...groups.map(g=>new Option(g+' ('+dialogs.filter(d=>d.location?.group===g).length+')',g)));
    group.hidden=!groups.length;
    function chapters(){
      const ch=[...new Set(dialogs.filter(d=>!group.value||d.location?.group===group.value).map(d=>d.location?.ch).filter(Boolean))];
      chap.replaceChildren(new Option('Tất cả chương',''),...ch.map(c=>new Option(c,c)));
      chap.hidden=ch.length<2;
    }
    chapters();
    group.onchange=()=>{chapters();renderTable()};
    chap.onchange=()=>renderTable();
    el('assetNotice').hidden=!groups.length;
    el('assetLang').textContent=(dialogs[0]?.location?.lang?new Intl.DisplayNames(['en'],{type:'language'}).of(dialogs[0].location.lang):'English');
    if(isUnityCapture(state.files.get(path)?.source)){el('assetNotice').hidden=true;el('assetScanNotice').hidden=false;el('assetScanNotice').textContent='Đã nhận dạng TextAsset: chỉ xuất từ điển XUnity; không sửa APK trực tiếp.';}
    if(isNaninovelSource(state.files.get(path)?.source)&&!supportedNaninovelLocale(parseNaninovelSource(state.files.get(path).source))){
     el('assetScanNotice').hidden=false;el('assetScanNotice').textContent='Dự án cũ: mở lại APK gốc để chuyển sang English. Không xóa dự án.';
    }
    el('emptyEditor').hidden=true;
    el('goEditor').hidden=false;
    ui.tableSearch.value='';ui.rowFilter.value='all';
  }
  renderFileList();
  renderTable();
  setBusy(false);
}

ui.btnOpenFiles.addEventListener('click', () => ui.fileInput.click());
ui.btnOpenFolder.addEventListener('click', () => ui.folderInput.click());
async function handleFileInput(input){
  try{
    if(state.busy)return;
    await importFiles(input.files);
  }catch(error){
    setStatus('Không thể nhập tệp: '+(error?.message||error),'');
    log(String(error?.message||error),'err');
  }finally{input.value='';}
}
ui.fileInput.addEventListener('change', () => handleFileInput(ui.fileInput));
ui.folderInput.addEventListener('change', () => handleFileInput(ui.folderInput));

ui.fileFilter.addEventListener('input', renderFileList);
ui.btnReload.addEventListener('click', async () => { await hydrateFromStorage(); });

ui.rowFilter.addEventListener('change', renderTable);
ui.tableSearch.addEventListener('input', debounce(renderTable, PERF.tableSearchMs));
ui.showWarnings.addEventListener('change', () => renderTable({ resetSel: false, resetScroll: false }));

ui.extractMode.addEventListener('change', () => {
  const p = state.activePath;
  if (p) {
    const f = state.files.get(p);
    if (f) {
      const engineId = fileEngine(f);
      const eng = getEngine(engineId);
      if (!eng.supportsExtractMode) {
        log(`${eng.label} does not support extract-mode tiers; ignoring.`, 'warn');
        return;
      }
      applyExtractMode(engineId);
      const migrated=carryLocaleDrafts(f.dialogs,extractDialogsFor(engineId,f.source,f.path),f.localeBackup||[]);f.dialogs=migrated.dialogs;f.localeBackup=migrated.excluded;
      syncFileMeta(f);
      if (ui.autoSave.checked) scheduleSaveActiveFile();
      renderTable();
      scheduleRefreshSidebar();
      log('Re-extracted current file using mode: ' + eng.core.getMode());
    }
  }
});

if (ui.scriptEngineSelect) {
  ENGINE_ORDER.forEach((id) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = ENGINES[id].label;
    ui.scriptEngineSelect.appendChild(opt);
  });
  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.textContent = 'Auto-detect (by extension/content)';
  ui.scriptEngineSelect.insertBefore(autoOpt, ui.scriptEngineSelect.firstChild);
  ui.scriptEngineSelect.value = 'auto';

  ui.scriptEngineSelect.addEventListener('change', () => {
    const manual = ui.scriptEngineSelect.value !== 'auto';
    if (ui.extractModeRow) {
      const eng = manual ? getEngine(ui.scriptEngineSelect.value) : null;
      ui.extractModeRow.style.display = (!manual || eng?.supportsExtractMode) ? '' : 'none';
    }
  });
}

if (ui.btnUndo) ui.btnUndo.addEventListener('click', undo);
if (ui.btnRedo) ui.btnRedo.addEventListener('click', redo);
if (ui.btnCopyOriginal) ui.btnCopyOriginal.addEventListener('click', copyOriginal);
if (ui.btnCopyTranslate) ui.btnCopyTranslate.addEventListener('click', copyTranslate);

document.addEventListener('keydown', (e) => {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (!mod) return;

  if (document.activeElement && document.activeElement.classList?.contains('trInput')) return;

  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
});

function syncEngineUI() {
  if (!Common || !ui.engineSelect) return;
  if (getPoolConfig().enabled) return; // the pool panel owns engine/key selection
  const engine = Common.normalizeEngineId(ui.engineSelect.value);
  const provider = Common.getEngineProvider(engine);
  const keyConfig = Common.getProviderKeyConfig(engine);
  if (ui.deepseekKeyRow) ui.deepseekKeyRow.style.display = (provider === 'deepseek' || provider === 'deepl') ? '' : 'none';
  if (ui.openaiKeyRow) ui.openaiKeyRow.style.display = (provider === 'openai' || provider === 'gemini' || provider === 'openrouter') ? '' : 'none';
  if ((provider === 'deepseek' || provider === 'deepl') && ui.apiKey) {
    ui.apiKey.placeholder = keyConfig.placeholder;
    const label = ui.deepseekKeyRow ? ui.deepseekKeyRow.querySelector('label') : null;
    if (label) label.textContent = keyConfig.label;
  }
  if ((provider === 'openai' || provider === 'gemini' || provider === 'openrouter') && ui.openaiApiKey) {
    ui.openaiApiKey.placeholder = keyConfig.placeholder;
    const label = ui.openaiKeyRow ? ui.openaiKeyRow.querySelector('label') : null;
    if (label) label.textContent = keyConfig.label;
  }
}

if (Common && ui.engineSelect) {
  Common.fillEngineSelect(ui.engineSelect, ui.engineSelect.value);
  ui.engineSelect.value = Common.normalizeEngineId(ui.engineSelect.value);
  ui.engineSelect.addEventListener('change', syncEngineUI);
  syncEngineUI();
}
initAiPanel({
  currentEngine: () => (Common && ui.engineSelect ? Common.normalizeEngineId(ui.engineSelect.value) : ''),
  onChange: (e) => { if (e && e.poolOff) syncEngineUI(); },
});
syncEngineUI();
if (Common && ui.targetLangSelect) {
  Common.fillTargetSelect(ui.targetLangSelect, ui.targetLangSelect.value || 'Vietnamese', 'label');
}

async function fillMissingFromTM(path,visible=null) {
  const f = state.files.get(path);
  if (!f) return 0;
  const target = ui.targetLangSelect.value;
  const pending = [];
  for (let i = 0; i < f.dialogs.length; i++) {
    const d = f.dialogs[i];
    if ((visible&&!visible.has(i))||hasTranslatedValue(d.translated)) continue;
    pending.push([i, String(d.location ? d.quote : d.maskedQuote ?? '')]);
  }
  if (!pending.length) return 0;

  const hits = await Store.tmGetMany(target, pending.map(([, key]) => key));
  let filled = 0;const changed=[];
  for (let i = 0; i < pending.length; i++) {
    const [rowIndex, key] = pending[i];
    const hit = hits.get(key);
    if (hit && hasTranslatedValue(hit.translation)) {
      const d = f.dialogs[rowIndex];
      if(d.location && invalidTranslation(d,fileEngine(f),String(hit.translation)))continue;
      const prevValue = d.translated;
      d.translated = String(hit.translation);changed.push(rowIndex);
      adjustFileTranslatedCount(f, prevValue, d.translated);
      filled++;
    }
    if ((i + 1) % PERF.tmYieldEvery === 0) await yieldToMain();
  }
  if(ui.autoSave.checked&&changed.length)scheduleSaveActiveFile(path,changed);
  return filled;
}

// Builds the list of (model, key) slots for this run. Pool mode uses the AI Pool panel;
// otherwise it is a single slot made from the classic engine dropdown + key box.
function buildRunSlots() {
  const pool = getPoolConfig();
  if (pool.enabled) {
    if (!pool.slots.length) {
      throw new Error(pool.models.length
        ? 'None of the selected models has an API key. Add key(s) in the AI Pool panel.'
        : 'AI Pool is on but no model is selected.');
    }
    return { slots: pool.slots, retries: pool.retries, skipped: pool.skipped };
  }

  const engine = Common ? Common.normalizeEngineId(ui.engineSelect.value) : ui.engineSelect.value;
  const provider = Common ? Common.getEngineProvider(engine) : null;
  const meta = Common ? Common.getEngineMeta(engine) : null;
  const apiKey = String(ui.apiKey.value || '').trim();
  const openaiApiKey = String(ui.openaiApiKey?.value || '').trim();

  if (engine === 'deepseek' && !apiKey) throw new Error('Missing DeepSeek API key.');
  if (engine === 'deepl' && !apiKey) throw new Error('Missing DeepL API key.');
  if (Common && Common.isOpenAIEngine(engine) && !openaiApiKey) {
    throw new Error('Missing ' + (provider === 'gemini' ? 'Gemini' : (provider === 'openrouter' ? 'OpenRouter' : 'OpenAI')) + ' API key.');
  }

  const keysByProvider = {};
  if (provider === 'deepseek' || provider === 'deepl') keysByProvider[provider] = [apiKey];
  else if (provider === 'openai' || provider === 'gemini' || provider === 'openrouter') keysByProvider[provider] = [openaiApiKey];

  const { slots } = buildSlots([{ id: engine, provider: provider || 'free', model: engine, label: meta?.label || engine }], keysByProvider);
  return { slots, retries: 2, skipped: [] };
}

function callSlot(slot, dialogs, targetLang) {
  switch (slot.kind) {
    case 'deepseek': return translateBatchDeepSeek(dialogs, targetLang, slot.key, { model: slot.model });
    case 'deepl': return translateBatchDeepL(dialogs, targetLang, slot.key);
    case 'chat': return translateBatchOpenAI(dialogs, targetLang, slot.key, slot.model, { provider: slot.provider });
    default: {
      if (slot.model === 'google') return translateBatchGoogle(dialogs, targetLang);
      if (slot.model === 'index-translate') return translateBatchIndexTranslate(dialogs, targetLang);
      return translateBatchLingva(dialogs, targetLang);
    }
  }
}

async function translateDialogs(path, indices) {
  const f = state.files.get(path);
  if (!f) return;
  const scriptEngine = getEngine(fileEngine(f));

  const targetLang = ui.targetLangSelect.value;
  const batch = clamp(Number(ui.batchSize.value || 20), 1, 80);

  const list = indices.map(i => ({ idx: i, d: f.dialogs[i] })).filter(x => x.d);
  if (!list.length) return;

  let plan;
  try {
    plan = buildRunSlots();
  } catch (e) {
    setStatus(String(e.message || e), '');
    log(String(e.message || e), 'err');
    return;
  }

  // Free web engines already fan out internally (up to 48 requests) — don't multiply that.
  const allFree = plan.slots.every((s) => s.kind === 'free');
  const parallel = allFree ? 1 : getParallel();

  const pool = new SlotPool(plan.slots);
  const jobs = [];
  for (let start = 0; start < list.length; start += batch) jobs.push({ items: list.slice(start, start + batch) });

  const modelCount = new Set(plan.slots.map((s) => s.modelId)).size;
  const runLabel = plan.slots.length > 1
    ? `${modelCount} model(s) · ${plan.slots.length} slot(s)`
    : plan.slots[0].label;

  setBusy(true);
  state.translating = true;
  state.cancel = false;
  setBusy(true);
  setStatus(`Translating ${list.length} line(s)…`, `${runLabel} → ${targetLang} · ${parallel}× parallel`);
  log(`Translate: ${runLabel} → ${targetLang} (${list.length} items, ${jobs.length} batch(es), ${parallel} parallel)`);
  if (plan.skipped.length) log(`Skipped (no API key): ${plan.skipped.map((m) => m.label).join(', ')}`, 'warn');

  let done = 0;
  let paintCount = 0;
  let sidebarDirty = false;
  const failedLines = [];

  const onResult = async (job, translated, slot) => {
    const changed=[];
    for (let i = 0; i < job.items.length; i++) {
      const { idx, d } = job.items[i];
      const prev = String(d.translated ?? '');
      const out = String(translated[i] ?? '');
      const unmasked = scriptEngine.unmaskTagsInText(out, d.placeholderMap);
      if(d.location&&(!hasTranslatedValue(unmasked)||invalidTranslation(d,fileEngine(f),String(unmasked)))){
        failedLines.push(idx);
        log('Câu '+(idx+1)+' thiếu nội dung hoặc sai mã. Đã giữ nguyên.','warn');
        continue;
      }
      d.translated = unmasked;changed.push(idx);
      if (adjustFileTranslatedCount(f, prev, unmasked)) sidebarDirty = true;

      pushHistory({ path, row: idx, field: 'translated', prev, next: String(unmasked ?? ''), ts: Date.now(), source: slot.label });

      if (ui.autoSave.checked && hasTranslatedValue(unmasked)) {
        Store.tmPut(targetLang, String(d.location ? d.quote : d.maskedQuote ?? ''), String(unmasked), { source: slot.label }).catch(() => {});
      }
    }

    if (ui.autoSave.checked) scheduleSaveActiveFile(path,changed);
    done += job.items.length;
    paintCount++;
    setStatus(`Translating… ${done}/${list.length}`, `${runLabel} → ${targetLang} · ${parallel}× parallel`);

    if (done === list.length || (paintCount % PERF.translatePaintEvery === 0)) {
      refreshActiveGridAfterMutation();
      updateUndoRedoButtons();
      if (sidebarDirty) { scheduleRefreshSidebar(); sidebarDirty = false; } else { updateProjectStats(); }
      await yieldToMain();
    }
  };

  let summary = null;
  try {
    summary = await runBatches({
      jobs,
      pool,
      concurrency: parallel,
      maxAttempts: plan.retries + 1,
      call: (slot, items) => callSlot(slot, items.map((x) => x.d), targetLang),
      onResult,
      onError: (job, err) => {
        failedLines.push(...job.items.map((x) => x.idx));
        log(`Batch of ${job.items.length} line(s) failed: ${String(err?.message || err).slice(0, 200)}`, 'err');
      },
      onLog: (m, level) => log(m, level),
      shouldStop: () => state.cancel,
    });
  } catch (e) {
    log('Translate aborted: ' + String(e?.message || e), 'err');
  } finally {
    state.translating = false;
    refreshActiveGridAfterMutation();
    updateUndoRedoButtons();
    scheduleRefreshSidebar();
    if (ui.autoSave.checked) scheduleSaveActiveFile(path);
    setBusy(false);
  }

  if (pool.size > 1) {
    for (const st of pool.stats()) {
      log(`${st.label} · ${st.keyLabel}: ${st.ok} ok, ${st.errors} err${st.dead ? ' — disabled (' + st.deadReason + ')' : ''}`);
    }
  }

  if (summary?.cancelled) setStatus(`Stopped. Translated ${done}/${list.length} line(s).`, '');
  else if (failedLines.length&&proLayout)setStatus('Còn '+failedLines.length+' câu lỗi. Kiểm tra nhật ký và dịch lại.','');
  else if (failedLines.length) setStatus(`Done with errors. Translated ${done}/${list.length}; ${failedLines.length} line(s) failed — run "Translate Untranslated" again.`, '');
  else setStatus(`Done. Translated ${done} line(s).`, '');
}

if (ui.btnStopTranslate) {
  ui.btnStopTranslate.addEventListener('click', () => {
    state.cancel = true;
    setStatus('Stopping after the current requests finish…', '');
  });
}

ui.btnTranslateMissing.addEventListener('click', async () => {
  const p = state.activePath;
  if (!p) return;
  const f = state.files.get(p);
  if (!f) return;

  const visible=proLayout?new Set(state.activeView):null;
  if (ui.useTMFirst.checked) {
    setBusy(true);
    setStatus('Applying TM…', '');
    const filled = await fillMissingFromTM(p,visible);
    if (filled) {
      log(`TM filled: ${filled} lines`);
      scheduleRefreshSidebar();
      refreshActiveGridAfterMutation();
      if (ui.autoSave.checked) scheduleSaveActiveFile();
    }
    setBusy(false);
  }

  const missing = [];
  for (let i = 0; i < f.dialogs.length; i++) {
    if(visible&&!visible.has(i))continue;
    const d = f.dialogs[i];
    if (!d.translated || !String(d.translated).trim()) missing.push(i);
  }
  await translateDialogs(p, missing);
});

ui.btnTranslateSelected.addEventListener('click', async () => {
  const p = state.activePath;
  if (!p) return;
  const indices = Array.from(state.activeSelected.values()).sort((a,b)=>a-b);
  await translateDialogs(p, indices);
});

function makeDownload(name, text) {
  const blob = text instanceof Blob?text:new Blob([text], { type: text instanceof Uint8Array?'application/octet-stream':'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, blob.size>100*1024*1024?60000:0);
}

function guardedExport(action){
 return async()=>{try{await action()}catch(e){alert(e.message);log(e.message,'err')}}
}
el('btnExportXUnity')?.addEventListener('click',guardedExport(async()=>{
  const f=getActiveFile();if(!f)throw Error('Mở một tệp trước khi xuất từ điển.');
  const result=exportXUnity(f.dialogs,(d,v)=>invalidTranslation(d,fileEngine(f),v));
  if(!result.count)throw Error('Chưa có bản dịch hợp lệ.');
  makeDownload('UnityLocalizer.txt',result.text);
  setStatus('Đã xuất '+result.count+' mục XUnity; bỏ '+result.conflicts+' nguồn có bản dịch mâu thuẫn và '+result.skipped+' mục chưa hợp lệ.','');
}));
ui.btnExportFile.addEventListener('click', guardedExport(async() => {
  const p = state.activePath;
  if (!p) return;
  const f = state.files.get(p);
  if (!f) return;

  const engineId = fileEngine(f);
  if(isRangeSource(f.source)){
   if(/(?:^|\/)aa\//i.test(p))throw Error('Gói Addressables cần bundle và catalog đồng bộ. Dùng Export ZIP.');
   const original=largeBundleSources.get(p);if(!original)throw Error('Mở lại gói Unity gốc để xuất.');
   setBusy(true);try{const r=await writeRangeSource(original,f.source,f.dialogs,(d,v)=>invalidTranslation(d,engineId,v),m=>setStatus(m,''));if(!r.changed)throw Error('Chưa có thay đổi cần xuất.');makeDownload(p.split('/').pop(),r.blob);setStatus('Đã xuất gói Unity.','');}finally{setBusy(false)}return;
  }
  const out = applyTranslationsFor(engineId, f.source, f.dialogs, '\n',undefined,f.path);
  if(isNaninovelSource(f.source)){
    const patch=JSON.parse(out),original=largeBundleSources.get(p);
    if(!patch.edits.length)throw Error('Chưa có thay đổi trong bản dịch tiếng Việt.');
    if(!original){makeDownload('data.unity3d.vnpatch.json',out);setStatus('Đã xuất patch. Mở lại APK gốc để xuất data.unity3d, hoặc dùng Export ZIP kèm công cụ.','');return;}
    setBusy(true);setStatus('Đang ghép lại data.unity3d…','');
    try{const result=await rebuildNaninovelBlob(original,patch);makeDownload('data.unity3d',result);setStatus('Đã xuất data.unity3d.','');}finally{setBusy(false)}return;
  }
  const restored = restoreLineEndings(out, f.eol);
  const base = p.split('/').pop();
  if(/(?:^|\/)aa\//i.test(p)&&isUnityFS(f.source)){alert('Gói Addressables cần bundle và catalog đồng bộ. Hãy mở APK/ZIP gốc và dùng Export ZIP để xuất cả hai.');return;}
  makeDownload(base || 'translated.txt', typeof restored==='string'&&f.encoding&&f.encoding!=='utf-8'?encodeUnityText(restored,f.encoding):restored);
}));

ui.btnExportZip.addEventListener('click', guardedExport(async() => {
  const files = [],bundleChanges=[];let naninovel=false;const patchIndex=[];
  for (const f of state.files.values()) {
    if(f.filteredOnly)continue;
    const engineId = fileEngine(f);
    if(isRangeSource(f.source)){
      if(!f.dialogs.some(d=>String(d.translated??'').trim()))continue;
      const original=largeBundleSources.get(f.path);if(!original)throw Error('Mở lại gói lớn gốc để xuất: '+f.path);
      const r=await writeRangeSource(original,f.source,f.dialogs,(d,v)=>invalidTranslation(d,engineId,v),m=>setStatus(m,''));if(!r.changed)continue;
      if(r.blob.size>128*1024*1024)throw Error('Gói xuất quá lớn để đóng ZIP trong trình duyệt.');
      const output=new Uint8Array(await r.blob.arrayBuffer());files.push({name:f.path,data:output});
      bundleChanges.push({...r,path:f.path,output,...(state.project.unityManifest?{original:new Uint8Array(await original.arrayBuffer())}:{})});continue;
    }
    if(isUnityCapture(f.source)&&!f.dialogs.some(d=>String(d.translated??'').trim()))continue;
    const out = applyTranslationsFor(engineId, f.source, f.dialogs, '\n',undefined,f.path);
    if(isNaninovelSource(f.source)){const patch=JSON.parse(out);if(patch.edits.length){const name=patchIndex.length?'data.unity3d-'+(patchIndex.length+1)+'.vnpatch.json':'data.unity3d.vnpatch.json';files.push({name,data:new TextEncoder().encode(out)});patchIndex.push(name+' = '+f.path);naninovel=true;}continue;}
    const restored = restoreLineEndings(out, f.eol);
    if(isUnityFS(f.source)&&out!==f.source)bundleChanges.push({path:f.path,original:f.source,output:out});
    files.push({ name: String(f.path).replaceAll('\\\\','/'), data: restored instanceof Uint8Array?restored:encodeUnityText(restored,f.encoding||'utf-8') });
  }
  if(naninovel){const helper=await fetch('../unity/apply_naninovel_patch.py');if(!helper.ok)throw Error('Không tải được công cụ áp patch.');files.push({name:'apply_naninovel_patch.py',data:new Uint8Array(await helper.arrayBuffer())});files.push({name:'HUONG-DAN-PATCH.txt',data:new TextEncoder().encode('Chạy: python apply_naninovel_patch.py data.unity3d data.unity3d.vnpatch.json data-patched.unity3d\nCó thể dùng APK gốc nếu dự án từ APK. Với RAR/PC, giải nén data.unity3d trước; thay đúng file trong thư mục game. Với APK, thay file và ký lại APK bằng công cụ phù hợp. Luôn sao lưu bản gốc.\nCác patch thuộc từng dự án riêng:\n'+patchIndex.join('\n'))});}
  if(!files.length)throw Error('Chưa có thay đổi cần xuất.');
  if(state.project.unityManifest&&bundleChanges.length){const item=await updateUnityManifest(state.project.unityManifest,bundleChanges);if(item)files.push(item)}
  if(bundleChanges.some(x=>/(?:^|\/)aa\//i.test(x.path))){if(!state.project.addressablesCatalog)throw Error('Hãy mở APK/ZIP gốc có catalog.bin trước để xuất Addressables an toàn.');const item=updateAddressablesCatalog(state.project.addressablesCatalog,bundleChanges);if(item)files.push(item)}
  downloadZip('vntl-export.zip', files);
  if(bundleChanges.some(x=>/(?:^|\/)aa\//i.test(x.path)))setStatus('Đã xuất bundle + catalog đồng bộ. Khi chèn vào APK: giữ nguyên đường dẫn, kiểu lưu ZIP và ký lại APK; luôn sao lưu bản gốc.','');
}));

ui.btnClear.addEventListener('click', async () => {
  if (!confirm(proLayout?'Xóa dự án trong trình duyệt và bộ nhớ dịch dùng chung cho ngôn ngữ hiện tại?':'Clear local project and TM for current target language?')) return;
  const target = ui.targetLangSelect.value;
  try {
    for(const timer of pendingSaves.values())clearTimeout(timer);
    pendingSaves.clear();
    await Promise.allSettled([...saveChains.values()]);
    await Store.deleteProject(PROJECT_ID);draftJournal?.clear();
    await Store.tmClear(target);
  } catch {}
  state.files.clear();largeBundleSources.clear();
  delete state.project.unityManifest;delete state.project.addressablesCatalog;
  state.activePath = null;
  state.importFeedback=false;
  ui.gridBody.innerHTML = '';
  updateProjectStats();
  renderFileList();
  enableActions();
  updateUndoRedoButtons();
  if(el('assetScanNotice')){el('assetScanNotice').hidden=true;el('assetScanNotice').textContent='';}
  setStatus('Cleared.', '');
});

function enableActions() {
  syncUnityLayout();
  const hasFile = !!state.activePath;
  if(el('goEditor')&&!hasFile){
   el('goEditor').hidden=el('assetNotice').hidden=el('group').hidden=el('chapter').hidden=true;
   el('emptyEditor').hidden=false;
  }
  ui.btnTranslateMissing.disabled = !hasFile;
  ui.btnTranslateSelected.disabled = !hasFile;
  ui.btnExportFile.disabled = !hasFile;
  ui.btnExportZip.disabled = visibleFilePaths().length === 0;
  ui.btnTmFillMissing.disabled = !hasFile;
}

ui.btnFind.addEventListener('click', () => {
  if (!state.activePath) return;
  state.find.matches = [];
  state.find.cursor = -1;
  ui.findStats.textContent = '0 matches.';
  openModal(ui.findModal);
  ui.findQuery.focus();
});

ui.btnTM.addEventListener('click', async () => {
  openModal(ui.tmModal);
  await renderTM();
});

ui.btnTmFillMissing.addEventListener('click', async () => {
  const p = state.activePath;
  if (!p) return;
  setBusy(true);
  setStatus('Applying TM…', '');
  const filled = await fillMissingFromTM(p);
  setBusy(false);
  refreshActiveGridAfterMutation();
  scheduleRefreshSidebar();
  ui.findStats.textContent = '';
  log(`TM filled: ${filled}`);
  if (ui.autoSave.checked) scheduleSaveActiveFile();
});

async function renderTM() {
  const target = ui.targetLangSelect.value;
  const q = String(ui.tmSearch.value || '').toLowerCase().trim();
  const list = await Store.tmList(target, 2000);
  ui.tmList.replaceChildren();
  const frag = document.createDocumentFragment();
  let shown = 0;

  for (const e of list) {
    const src = String(e.sourceMasked ?? '');
    const tr = String(e.translation ?? '');
    if (q && !src.toLowerCase().includes(q) && !tr.toLowerCase().includes(q)) continue;

    const item = document.createElement('div');
    item.className = 'tm-item';

    const top = document.createElement('div');
    top.className = 'tm-top';

    const k = document.createElement('div');
    k.className = 'tm-k';

    const key = String(e.key ?? '');
    const updatedAt = String(e.updatedAt ?? '');
    const count = String(e.count ?? 1);
    k.textContent = `${key} · ${updatedAt} · x${count}`;

    const actions = document.createElement('div');
    actions.className = 'tm-actions';

    const del = document.createElement('button');
    del.className = 'btn';
    del.type = 'button';
    del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      await Store.tmDelete(key);
      await renderTM();
    });

    actions.appendChild(del);
    top.append(k, actions);

    const srcEl = document.createElement('div');
    srcEl.className = 'tm-src';
    srcEl.textContent = src;

    const trEl = document.createElement('div');
    trEl.className = 'tm-tr';
    trEl.textContent = tr;

    item.append(top, srcEl, trEl);
    frag.appendChild(item);

    shown++;
    if (shown % PERF.tmYieldEvery === 0) {
      ui.tmList.appendChild(frag);
      await yieldToMain();
    }
    if (shown >= PERF.tmRenderLimit) break;
  }

  ui.tmList.appendChild(frag);
}

ui.tmSearch.addEventListener('input', debounce(renderTM, PERF.tableSearchMs));

ui.btnTmExport.addEventListener('click', async () => {
  const target = ui.targetLangSelect.value;
  const json = await Store.tmExport(target);
  makeDownload(`tm-${(LANG_TO_CODE[target] || target).toLowerCase()}.json`, json);
});

ui.btnTmImport.addEventListener('click', () => ui.tmImportInput.click());
ui.tmImportInput.addEventListener('change', async () => {
  const f = ui.tmImportInput.files?.[0];
  if (!f) return;
  const txt = await f.text();
  try {
    const n = await Store.tmImport(txt);
    log(`Imported TM entries: ${n}`);
  } catch (e) {
    log('TM import failed: ' + (e?.message || e), 'err');
  }
  ui.tmImportInput.value = '';
  await renderTM();
});

ui.btnTmClear.addEventListener('click', async () => {
  const target = ui.targetLangSelect.value;
  if (!confirm(`Clear TM for target: ${target}?`)) return;
  await Store.tmClear(target);
  await renderTM();
});

function computeFindMatches() {
  const p = state.activePath;
  if (!p) return [];
  const f = state.files.get(p);
  if (!f) return [];

  const q = ui.findQuery.value;
  const re = buildMatcher(q, ui.findRegex.checked, ui.findCase.checked);
  if (!re) return [];

  const scope = ui.findScope.value;
  const rowsMode = ui.findRows.value;

  if (scope === 'source') {
    log('Replace does not modify Source. Switch scope to Translation/Both.', 'warn');
    return;
  }

  let candidates = [];
  if (rowsMode === 'selected') candidates = Array.from(state.activeSelected.values());
  else if (rowsMode === 'filtered') candidates = state.activeView.slice();
  else candidates = f.dialogs.map((_, i) => i);

  const matches = [];
  for (const i of candidates) {
    const d = f.dialogs[i];
    if (!d) continue;
    if (scope === 'source' || scope === 'both') {
      for (const m of findAllInText(d.quote || '', re)) matches.push({ row: i, field: 'source', index: m.index, len: m.len });
    }
    if (scope === 'translation' || scope === 'both') {
      for (const m of findAllInText(d.translated || '', re)) matches.push({ row: i, field: 'translation', index: m.index, len: m.len });
    }
  }
  return sortMatches(matches);
}

function focusMatch(m) {
  const p = state.activePath;
  if (!p) return;

  let pos = state.virtual.viewIndexByRow.get(m.row);
  if (pos == null) {
    if(el('chapter')){el('group').value='';el('chapter').value=''}
    ui.rowFilter.value = 'all';
    ui.tableSearch.value = '';
    renderTable({ resetSel: false, resetScroll: false });
    pos = state.virtual.viewIndexByRow.get(m.row);
  }
  if (pos == null) return;

  const wrap = ui.tableWrap;
  const rowH = state.virtual.rowHeight;
  const targetTop = Math.max(0, pos * rowH - (wrap.clientHeight / 2) + (rowH / 2));
  wrap.scrollTo({ top: targetTop, behavior: 'smooth' });

  let tries = 0;
  const tryFocus = () => {
    tries++;
    renderVirtual(true);
    const r2 = ui.gridBody.querySelector(`tr[data-idx="${m.row}"]`);
    if (!r2) {
      if (tries < 30) requestAnimationFrame(tryFocus);
      return;
    }
    if (m.field === 'translation') {
      const ta = r2.querySelector('.trInput');
      ta.focus();
      const start = m.index;
      const end = m.index + m.len;
      ta.setSelectionRange(start, end);
    }
  };
  requestAnimationFrame(tryFocus);
}

function updateFindUI() {
  const total = state.find.matches.length;
  ui.findStats.textContent = total ? `${total} matches. (${state.find.cursor + 1}/${total})` : '0 matches.';
}

function ensureMatches() {
  state.find.matches = computeFindMatches();
  state.find.cursor = state.find.matches.length ? 0 : -1;
  updateFindUI();
  if (state.find.cursor >= 0) focusMatch(state.find.matches[state.find.cursor]);
}

ui.findQuery.addEventListener('input', debounce(ensureMatches, 180));
ui.findCase.addEventListener('change', ensureMatches);
ui.findRegex.addEventListener('change', ensureMatches);
ui.findScope.addEventListener('change', ensureMatches);
ui.findRows.addEventListener('change', ensureMatches);

ui.btnFindNext.addEventListener('click', () => {
  const total = state.find.matches.length;
  if (!total) return;
  state.find.cursor = nextIndex(total, state.find.cursor, +1);
  updateFindUI();
  focusMatch(state.find.matches[state.find.cursor]);
});

ui.btnFindPrev.addEventListener('click', () => {
  const total = state.find.matches.length;
  if (!total) return;
  state.find.cursor = nextIndex(total, state.find.cursor, -1);
  updateFindUI();
  focusMatch(state.find.matches[state.find.cursor]);
});

ui.btnReplaceAll.addEventListener('click', async () => {
  const p = state.activePath;
  if (!p) return;
  const f = state.files.get(p);
  if (!f) return;

  const re = buildMatcher(ui.findQuery.value, ui.findRegex.checked, ui.findCase.checked);
  if (!re) return;

  const scope = ui.findScope.value;
  const rowsMode = ui.findRows.value;

  if (scope === 'source') {
    log('Replace does not modify Source. Switch scope to Translation/Both.', 'warn');
    return;
  }

  let candidates = [];
  if (rowsMode === 'selected') candidates = Array.from(state.activeSelected.values());
  else if (rowsMode === 'filtered') candidates = state.activeView.slice();
  else candidates = f.dialogs.map((_, i) => i);

  let replaced = 0;const changed=[];
  const rep = ui.replaceQuery.value;

  for (const i of candidates) {
    const d = f.dialogs[i];
    if (!d) continue;

    if (scope === 'translation' || scope === 'both') {
      const before = d.translated || '';
      const after = replaceAll(before, re, rep);
      if (after !== before){replaced++;changed.push(i)}
      d.translated = after;
      adjustFileTranslatedCount(f, before, after);
      if (String(after).trim()) Store.tmPut(ui.targetLangSelect.value, String(d.location ? d.quote : d.maskedQuote ?? ''), String(after), { source: 'findreplace' }).catch(()=>{});
    }
  }

  refreshActiveGridAfterMutation();
  scheduleRefreshSidebar();
  ensureMatches();

  if (ui.autoSave.checked) scheduleSaveActiveFile(p,changed);
  log(`Replace all: ${replaced} replacements`);
});

ui.btnReplaceOne.addEventListener('click', async () => {
  if (state.find.cursor < 0) return;
  const m = state.find.matches[state.find.cursor];
  if (m.field !== 'translation') {
    log('Replace works on Translation field. Change "In" to Translation/Both.', 'warn');
    return;
  }
  const p = state.activePath;
  const f = state.files.get(p);
  const d = f.dialogs[m.row];
  const re = buildMatcher(ui.findQuery.value, ui.findRegex.checked, ui.findCase.checked);
  if (!re) return;
  const rep = ui.replaceQuery.value;

  const text = String(d.translated || '');
  re.lastIndex = 0;
  let mm;
  let found = null;
  while ((mm = re.exec(text)) !== null) {
    if (mm.index === m.index) { found = mm; break; }
    if (mm[0].length === 0) re.lastIndex++;
  }
  if (!found) { ensureMatches(); return; }
  const before = text.slice(0, found.index);
  const after = text.slice(found.index + found[0].length);
  const out = before + String(rep ?? '') + after;
  const prevValue = d.translated;
  d.translated = out;
  adjustFileTranslatedCount(f, prevValue, out);

  Store.tmPut(ui.targetLangSelect.value, String(d.location ? d.quote : d.maskedQuote ?? ''), String(out), { source: 'findreplace' }).catch(()=>{});
  if (ui.autoSave.checked) scheduleSaveActiveFile(p,[m.row]);
  refreshActiveGridAfterMutation();
  scheduleRefreshSidebar();
  ensureMatches();
});

ui.btnExportFile.disabled = true;
ui.btnExportZip.disabled = true;
ui.btnTranslateMissing.disabled = true;
ui.btnTranslateSelected.disabled = true;

ui.targetLangSelect.addEventListener('change', async () => {
  if (!ui.tmModal.hidden) await renderTM();
});

const specialized = id=>id==='unity'||id==='godot';
const preset = requestedEngine;
function selectLocalization(){
 const id=ui.scriptEngineSelect.value, eng=getEngine(id), enabled=specialized(id);
 document.body.classList.toggle('localizing',enabled);
 el('localizationHelp').hidden=!enabled;
 const accepted=enabled?eng.exts:[...new Set(Object.values(ENGINES).flatMap(x=>x.exts))];
 ui.fileInput.accept=ui.folderInput.accept=(id==='unity'?[...accepted,'application/octet-stream']:accepted).join(',');
 if(!enabled)return;
 const name=id==='unity'?'Unity':'Godot';
 document.title='Pro '+name+' Translator | VN Translator';
 if(el('helpButton')){
  document.querySelector('.brand-subtitle').textContent='Pro '+name+' Translator';
  el('emptyTitle').textContent='Pro '+name+' Translator';
  el('emptyHint').textContent=id==='unity'?'Mở ZIP/APK, thư mục Localization hoặc resources.assets trong thư mục *_Data.':'Mở cảnh .tscn, tài nguyên .tres hoặc bảng dịch .po.';
  el('emptyFormats').textContent=accepted.join(' · ');
 }
 el('localizationTitle').textContent=name+' Translator';
 el('formats').textContent=accepted.join(' · ');
 el('formatTip').textContent=id==='unity'?
 'Mở ZIP game hoặc APK để tự tìm gói kịch bản Unity .bin/.bundle và CSV/TSV trong thư mục Localization/english (Auto ưu tiên tiếng Anh; nếu chỉ có một ngôn ngữ nguồn được nhận diện, dùng ngôn ngữ đó). Hỗ trợ Lean CSV, bảng key;value, CSV/TSV, JSON/Unity YAML, Yarn, Ink JSON, XML Localization, TXT/XUnity, JSON xuất từ Decrypt-Translate và XLIFF 1.2/2.0 nguồn English/Japanese đích Vietnamese (text thuần; bỏ qua inline XML phức tạp). Nếu không có bảng ngôn ngữ, công cụ thử resources.assets (tối đa 96 MiB, các bảng dữ liệu Unity tương thích). ZIP xuất giữ nguyên đường dẫn và cập nhật manifest tương ứng khi có; sao lưu rồi chép đè đúng thư mục và chọn ngôn ngữ gốc tương ứng. Với Naninovel, I2 Localization, Utage và ScenarioData trong data.unity3d, Auto ưu tiên English; Auto còn nhận nguồn đơn ngôn ngữ khác trong ScenarioData, StringTable và bảng CSV/JSON có cấu trúc đã xác minh. English only chỉ lấy tiếng Anh. Không dùng bản Việt có sẵn. Export File tạo gói dữ liệu và Export ZIP tạo patch kèm công cụ. Dự án cũ cần mở lại APK gốc để chuyển sang English. Không xuất APK đã ký; chưa hỗ trợ mọi dạng .bundle hay .assets.':
 'Dùng cảnh .tscn, tài nguyên chữ .tres, CSV, JSON hoặc PO. Site lấy các trường giao diện như text, tooltip_text và title. Với PO, site ghi bản dịch vào msgstr và bỏ qua dạng số nhiều. Hãy trích xuất dữ liệu trước, không mở trực tiếp .pck.';
 ui.targetLangSelect.value='Vietnamese';
 if(el('helpButton')&&ui.targetLangSelect.selectedOptions[0])ui.targetLangSelect.selectedOptions[0].textContent='Tiếng Việt';
 ui.extractModeRow.hidden=true;
}
ui.scriptEngineSelect.addEventListener('change',()=>{
 if(specialized(ui.scriptEngineSelect.value)&&!el('helpButton')){
  location.href='../'+ui.scriptEngineSelect.value+'/';return
 }
 ui.extractModeRow.hidden=false; selectLocalization()
});
if(el('localizationHelp')&&proLayout){
 const button=document.createElement('button');button.className='btn';button.type='button';button.textContent='Backup translation progress';
 button.addEventListener('click',()=>{
  const files=[...state.files.values()].map(f=>({path:f.path,engine:fileEngine(f),dialogs:mergeDraftBackups(f.dialogs),excluded:f.localeBackup||[]}));
  const payload={format:'VN_TRANSLATOR_PROGRESS',project:PROJECT_ID,exportedAt:new Date().toISOString(),files,pending:draftJournal?.read()||[]};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='vn-translator-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 const help=el('localizationHelp');help.insertBefore(button,help.children[1]||null);
}
el('helpButton')?.addEventListener('click',()=>el('localizationHelp').showModal());
el('emptyDemo')?.addEventListener('click',()=>el('demoFile').click());
el('emptyOpen')?.addEventListener('click',()=>ui.fileInput.click());
el('goEditor')?.addEventListener('click',()=>{ui.tableWrap.tabIndex=0;ui.tableWrap.focus({preventScroll:true});});
el('toProject')?.addEventListener('click',()=>window.scrollTo(0,0));
el('demoFile').addEventListener('click',async()=>{
 el('localizationHelp').close?.();
 const unity=ui.scriptEngineSelect.value==='unity';
 const example=unity?'Key,Id,English (en),Vietnamese (vi)\r\nMENU_PLAY,101,New Game,\r\nMENU_EXIT,102,Exit,\r\nWELCOME,103,"Welcome, {0}!",\r\n':
 '[gd_scene format=3]\n[node name="Main" type="Control"]\n[node name="StartButton" type="Button" parent="."]\ntext = "New Game"\ntooltip_text = "Continue"\n[node name="Label" type="Label" parent="."]\ntext = "Welcome, %s!"\n';
 await importFiles([new File([example],unity?'Localization.csv':'Menu.tscn',{type:'text/plain'})]);
});
if(specialized(preset)){
 ui.scriptEngineSelect.value=preset;
 selectLocalization()
}

await hydrateFromStorage();
enableActions();
