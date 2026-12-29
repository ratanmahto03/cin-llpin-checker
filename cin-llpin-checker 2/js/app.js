// js/app.js
// Full-featured entry point: bulk paste, drag-and-drop (.txt/.csv),
// duplicate detection, KPI cards, clickable Top States pills,
// Incorporation Era bar chart, filter pills, segment breakdown modal,
// OCR one-click fixes, CSV/TSV/Print export, and toast notifications.

import { SAMPLE_PRESETS } from './data.js';
import { validateBulk } from './validator.js';

const idInput = document.getElementById('id-input');
const checkBtn = document.getElementById('check-btn');
const clearBtn = document.getElementById('clear-btn');
const copyResultsBtn = document.getElementById('copy-results-btn');
const summarySection = document.getElementById('summary-section');
const emptyState = document.getElementById('empty-state');
const resultsContainer = document.getElementById('results-container');
const inputCard = idInput?.closest('section');

const statTotal = document.getElementById('stat-total');
const statValid = document.getElementById('stat-valid');
const statInvalid = document.getElementById('stat-invalid');
const statSplit = document.getElementById('stat-split');

let currentResults = [];
let activeFilter = 'ALL';
let activeStateFilter = null;

let insightsContainer;
let toolbarContainer;
let toastContainer;
let modalBackdrop;

initDynamicUI();

function initDynamicUI() {
  insightsContainer = document.createElement('section');
  insightsContainer.id = 'insights-section';
  insightsContainer.className = 'hidden grid-cols-1 gap-4 lg:grid-cols-2';
  summarySection?.insertAdjacentElement('afterend', insightsContainer);

  toolbarContainer = document.createElement('div');
  toolbarContainer.id = 'results-toolbar';
  toolbarContainer.className =
    'no-print hidden flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between';
  resultsContainer?.insertAdjacentElement('beforebegin', toolbarContainer);

  toastContainer = document.createElement('div');
  toastContainer.id = 'toast-container';
  toastContainer.className =
    'no-print pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2';
  document.body.appendChild(toastContainer);

  modalBackdrop = document.createElement('div');
  modalBackdrop.id = 'segment-modal';
  modalBackdrop.className =
    'no-print fixed inset-0 z-50 hidden items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm';
  modalBackdrop.innerHTML = `
    <div class="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h3 id="modal-title" class="font-mono text-base font-semibold text-slate-900"></h3>
          <p id="modal-subtitle" class="text-xs text-slate-500"></p>
        </div>
        <button
          type="button"
          id="modal-close-btn"
          class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close modal"
        >
          ✕
        </button>
      </div>
      <div id="modal-body" class="max-h-[65vh] overflow-y-auto overflow-x-auto p-5"></div>
      <div class="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
        <button
          type="button"
          id="modal-done-btn"
          class="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          Done
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modalBackdrop);

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  modalBackdrop.querySelector('#modal-close-btn')?.addEventListener('click', closeModal);
  modalBackdrop.querySelector('#modal-done-btn')?.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(message, variant = 'success') {
  const palette = {
    success: 'bg-slate-900 text-white border-slate-800',
    info: 'bg-indigo-600 text-white border-indigo-700',
    warning: 'bg-amber-600 text-white border-amber-700',
    error: 'bg-rose-600 text-white border-rose-700',
  };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg transition-all duration-200 ${palette[variant] || palette.success}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-1');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

function annotateDuplicates(results) {
  const counts = new Map();
  for (const r of results) {
    const key = r.normalized || r.raw;
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return results.map((r) => {
    const key = r.normalized || r.raw;
    const count = counts.get(key) || 1;
    return { ...r, isDuplicate: count > 1, duplicateCount: count };
  });
}

function renderInsights(results) {
  const validCins = results.filter((r) => r.isValid && r.type === 'CIN');
  if (validCins.length === 0) {
    insightsContainer.classList.add('hidden');
    insightsContainer.classList.remove('grid');
    insightsContainer.innerHTML = '';
    return;
  }

  const stateMap = new Map();
  for (const r of validCins) {
    const code = r.decoded.stateCode;
    const existing = stateMap.get(code) || { code, name: r.decoded.stateName, count: 0 };
    existing.count += 1;
    stateMap.set(code, existing);
  }
  const topStates = [...stateMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const statePillsHtml = topStates
    .map((st) => {
      const isActive = activeStateFilter === st.code;
      return `
        <button
          type="button"
          data-state-filter="${escapeHtml(st.code)}"
          class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
            isActive
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
          }"
          title="${escapeHtml(st.name)}"
        >
          <span class="font-mono font-semibold">${escapeHtml(st.code)}</span>
          <span class="opacity-75">&bull; ${st.count}</span>
        </button>
      `;
    })
    .join('');

  const eras = [
    { label: 'Pre-1990', count: 0, color: 'bg-slate-500' },
    { label: '1990–2009', count: 0, color: 'bg-sky-500' },
    { label: '2010–2019', count: 0, color: 'bg-indigo-500' },
    { label: '2020–2026', count: 0, color: 'bg-emerald-500' },
  ];

  for (const r of validCins) {
    const y = r.decoded.year;
    if (y < 1990) eras[0].count += 1;
    else if (y <= 2009) eras[1].count += 1;
    else if (y <= 2019) eras[2].count += 1;
    else eras[3].count += 1;
  }

  const maxEraCount = Math.max(...eras.map((e) => e.count), 1);
  const eraBarsHtml = eras
    .map((era) => {
      const pct = Math.round((era.count / maxEraCount) * 100);
      return `
        <div class="flex items-center gap-3 text-xs">
          <span class="w-20 shrink-0 font-mono text-[11px] text-slate-600">${era.label}</span>
          <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div class="h-full rounded-full ${era.color} transition-all duration-300" style="width: ${pct}%"></div>
          </div>
          <span class="w-6 shrink-0 text-right font-mono text-[11px] font-semibold text-slate-700">${era.count}</span>
        </div>
      `;
    })
    .join('');

  insightsContainer.innerHTML = `
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">Top States / RoC Codes</h3>
        ${
          activeStateFilter
            ? `<button type="button" data-state-filter="" class="no-print text-[11px] font-medium text-indigo-600 hover:underline">Clear filter</button>`
            : `<span class="text-[11px] text-slate-400">Click pill to filter</span>`
        }
      </div>
      <div class="mt-3 flex flex-wrap gap-2">${statePillsHtml}</div>
    </div>

    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">Incorporation Era Distribution</h3>
      <div class="mt-3 space-y-2.5">${eraBarsHtml}</div>
    </div>
  `;

  insightsContainer.classList.remove('hidden');
  insightsContainer.classList.add('grid');
}

function renderToolbar(results) {
  const counts = {
    ALL: results.length,
    VALID: results.filter((r) => r.isValid).length,
    INVALID: results.filter((r) => !r.isValid).length,
    CIN: results.filter((r) => r.type === 'CIN').length,
    LLPIN: results.filter((r) => r.type === 'LLPIN').length,
    DUPLICATE: results.filter((r) => r.isDuplicate).length,
  };

  const pills = [
    { key: 'ALL', label: 'All' },
    { key: 'VALID', label: 'Valid' },
    { key: 'INVALID', label: 'Invalid' },
    { key: 'CIN', label: 'CIN' },
    { key: 'LLPIN', label: 'LLPIN' },
    { key: 'DUPLICATE', label: 'Duplicates' },
  ];

  const pillsHtml = pills
    .map((p) => {
      const active = activeFilter === p.key;
      return `
        <button
          type="button"
          data-filter="${p.key}"
          class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
            active
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }"
        >
          <span>${p.label}</span>
          <span class="font-mono text-[10px] opacity-80">${counts[p.key]}</span>
        </button>
      `;
    })
    .join('');

  toolbarContainer.innerHTML = `
    <div class="flex flex-wrap items-center gap-1.5">${pillsHtml}</div>
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" data-export="csv" class="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
        Export CSV
      </button>
      <button type="button" data-export="tsv" class="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
        Copy TSV
      </button>
      <button type="button" data-export="print" class="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700">
        Print / PDF
      </button>
    </div>
  `;
  toolbarContainer.classList.remove('hidden');
  toolbarContainer.classList.add('flex');
}

function buildCinAnatomyBar(result) {
  const { decoded } = result;
  const segments = [
    { label: 'Listing', value: decoded.listingCode, desc: decoded.listingLabel, classes: 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100', pos: 'Pos 1' },
    { label: 'NIC Code', value: decoded.nicCode, desc: decoded.nicSector, classes: 'bg-violet-50 border-violet-200 text-violet-800 hover:bg-violet-100', pos: 'Pos 2–6' },
    { label: 'State / RoC', value: decoded.stateCode, desc: decoded.stateName, classes: 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100', pos: 'Pos 7–8' },
    { label: 'Year', value: String(decoded.year), desc: `Incorporated in ${decoded.year}`, classes: 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100', pos: 'Pos 9–12' },
    { label: 'Type', value: decoded.companyType, desc: decoded.companyTypeLabel, classes: 'bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100', pos: 'Pos 13–15' },
    { label: 'Reg No.', value: decoded.regNumber, desc: `RoC Sequential Registration #${decoded.regNumber}`, classes: 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/70', pos: 'Pos 16–21' },
  ];

  const chips = segments
    .map(
      (seg) => `
      <button
        type="button"
        class="anatomy-seg flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition focus:outline-none focus:ring-2 focus:ring-indigo-400 ${seg.classes}"
        data-seg-label="${escapeHtml(seg.label)}"
        data-seg-pos="${escapeHtml(seg.pos)}"
        data-seg-value="${escapeHtml(seg.value)}"
        data-seg-desc="${escapeHtml(seg.desc)}"
      >
        <span class="text-[10px] font-medium uppercase tracking-wider opacity-75">${escapeHtml(seg.label)}</span>
        <span class="font-mono text-sm font-semibold tracking-wide">${escapeHtml(seg.value)}</span>
      </button>`
    )
    .join('');

  return `
    <div class="cin-anatomy mt-3 space-y-2">
      <div class="flex flex-wrap gap-1.5">${chips}</div>
      <div class="anatomy-tooltip rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Hover or tap any segment above to inspect its meaning.
      </div>
    </div>
  `;
}

function renderHighlightedErrors(normalized, errors) {
  if (!normalized || !errors.length) return '';
  const badPositions = new Set();
  for (const err of errors) {
    if (err.field === 'Length') continue;
    for (let p = err.start; p <= err.end; p++) badPositions.add(p);
  }
  if (badPositions.size === 0) return '';

  const chars = [...normalized]
    .map((ch, idx) =>
      badPositions.has(idx + 1)
        ? `<mark class="rounded bg-rose-200 px-0.5 font-semibold text-rose-900 underline decoration-rose-500 decoration-2">${escapeHtml(ch)}</mark>`
        : `<span>${escapeHtml(ch)}</span>`
    )
    .join('');

  return `
    <div class="mt-2 rounded-lg border border-rose-100 bg-rose-50/60 px-3 py-2 font-mono text-xs tracking-wider text-slate-700">
      ${chars}
    </div>
  `;
}

function renderResultCard(result, originalIndex, renderIndex) {
  const statusBadge = result.isValid
    ? `<span class="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Valid</span>`
    : `<span class="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">Invalid</span>`;

  const duplicateBadge = result.isDuplicate
    ? `<span class="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Duplicate &times;${result.duplicateCount}</span>`
    : '';

  const typeBadge = `<span class="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">${escapeHtml(result.type)}</span>`;

  const breakdownBtn = result.isValid
    ? `<button type="button" data-open-modal-index="${originalIndex}" class="no-print rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700">Breakdown</button>`
    : '';

  let bodyHtml = '';

  if (result.isValid && result.type === 'CIN') {
    bodyHtml = buildCinAnatomyBar(result);
  } else if (result.isValid && result.type === 'LLPIN') {
    bodyHtml = `
      <div class="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
        <span class="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-indigo-800">
          Prefix: <strong class="font-mono">${escapeHtml(result.decoded.prefix)}</strong>
        </span>
        <span class="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-800">
          Sequence: <strong class="font-mono">${escapeHtml(result.decoded.sequence)}</strong>
        </span>
      </div>
    `;
  } else {
    const errorItems = result.errors
      .map(
        (err) => `<li class="text-xs text-rose-700"><span class="font-semibold">${escapeHtml(err.field)}:</span> ${escapeHtml(err.message)}</li>`
      )
      .join('');

    const suggestionBlock = result.suggestion
      ? `
      <div class="mt-3 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="text-xs font-semibold text-amber-900">
            OCR Auto-Fix Suggestion: <span class="ml-1 font-mono text-amber-950">${escapeHtml(result.suggestion.value)}</span>
          </p>
          <p class="mt-0.5 text-[11px] text-amber-800">${escapeHtml(result.suggestion.changes.join(' • '))}</p>
        </div>
        <button
          type="button"
          data-apply-fix-index="${originalIndex}"
          class="no-print shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700"
        >
          Apply Fix
        </button>
      </div>`
      : '';

    bodyHtml = `
      ${renderHighlightedErrors(result.normalized, result.errors)}
      <ul class="mt-2 list-inside list-disc space-y-1">${errorItems}</ul>
      ${suggestionBlock}
    `;
  }

  return `
    <article
      class="result-card rounded-xl border ${result.isValid ? 'border-slate-200' : 'border-rose-200'} bg-white p-4 shadow-sm sm:p-5"
      style="animation-delay: ${Math.min(renderIndex * 25, 220)}ms"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-mono text-sm font-semibold tracking-wide text-slate-900 sm:text-base">
            ${escapeHtml(result.normalized || result.raw)}
          </span>
          ${typeBadge}
          ${duplicateBadge}
        </div>
        <div class="flex items-center gap-2">
          ${breakdownBtn}
          ${statusBadge}
        </div>
      </div>
      ${bodyHtml}
    </article>
  `;
}

function openSegmentModal(result) {
  const titleEl = modalBackdrop.querySelector('#modal-title');
  const subtitleEl = modalBackdrop.querySelector('#modal-subtitle');
  const bodyEl = modalBackdrop.querySelector('#modal-body');

  titleEl.textContent = result.normalized;
  subtitleEl.textContent =
    result.type === 'CIN'
      ? '21-Character Corporate Identification Number Breakdown'
      : 'Limited Liability Partnership Identification Number Breakdown';

  const rows =
    result.type === 'CIN'
      ? [
          ['Position 1', 'Listing Status', result.decoded.listingCode, result.decoded.listingLabel],
          ['Positions 2–6', 'NIC Industry Code', result.decoded.nicCode, result.decoded.nicSector],
          ['Positions 7–8', 'State / MCA RoC', result.decoded.stateCode, result.decoded.stateName],
          ['Positions 9–12', 'Incorporation Year', String(result.decoded.year), `Registered in ${result.decoded.year}`],
          ['Positions 13–15', 'Company Category', result.decoded.companyType, result.decoded.companyTypeLabel],
          ['Positions 16–21', 'Registration No.', result.decoded.regNumber, 'Sequential RoC registration number'],
        ]
      : [
          ['Positions 1–3', 'Alpha Prefix', result.decoded.prefix, '3-letter MCA LLP prefix'],
          ['Separator', 'Hyphen', '-', 'Standard formatting separator'],
          ['Positions 4–7', 'Sequence Number', result.decoded.sequence, '4-digit sequential LLP identifier'],
        ];

  bodyEl.innerHTML = `
    <table class="w-full min-w-[400px] border-collapse text-left text-xs">
      <thead>
        <tr class="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
          <th class="pb-2 pr-3 font-medium">Position</th>
          <th class="pb-2 pr-3 font-medium">Field</th>
          <th class="pb-2 pr-3 font-medium">Value</th>
          <th class="pb-2 font-medium">Meaning</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${rows
          .map(
            ([pos, field, val, desc]) => `
          <tr>
            <td class="py-2.5 pr-3 font-mono text-slate-500">${escapeHtml(pos)}</td>
            <td class="py-2.5 pr-3 font-medium text-slate-800">${escapeHtml(field)}</td>
            <td class="py-2.5 pr-3"><span class="rounded bg-indigo-50 px-1.5 py-0.5 font-mono font-semibold text-indigo-700">${escapeHtml(val)}</span></td>
            <td class="py-2.5 text-slate-600">${escapeHtml(desc)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;

  modalBackdrop.classList.remove('hidden');
  modalBackdrop.classList.add('flex');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalBackdrop.classList.remove('flex');
}

function getFilteredEntries() {
  return currentResults
    .map((result, originalIndex) => ({ result, originalIndex }))
    .filter(({ result }) => {
      if (activeStateFilter && result.decoded?.stateCode !== activeStateFilter) {
        return false;
      }
      if (activeFilter === 'VALID') return result.isValid;
      if (activeFilter === 'INVALID') return !result.isValid;
      if (activeFilter === 'CIN') return result.type === 'CIN';
      if (activeFilter === 'LLPIN') return result.type === 'LLPIN';
      if (activeFilter === 'DUPLICATE') return result.isDuplicate;
      return true;
    });
}

function renderFilteredResults() {
  renderInsights(currentResults);
  renderToolbar(currentResults);

  const filtered = getFilteredEntries();
  if (filtered.length === 0) {
    resultsContainer.innerHTML = `
      <div class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        No results match the current filter. Try selecting <strong>All</strong>.
      </div>
    `;
    return;
  }

  resultsContainer.innerHTML = filtered
    .map(({ result, originalIndex }, idx) =>
      renderResultCard(result, originalIndex, idx)
    )
    .join('');
}

function runValidation() {
  const { results, summary } = validateBulk(idInput.value);
  currentResults = annotateDuplicates(results);

  if (currentResults.length === 0) {
    summarySection.classList.add('hidden');
    summarySection.classList.remove('grid');
    insightsContainer.classList.add('hidden');
    insightsContainer.classList.remove('grid');
    toolbarContainer.classList.add('hidden');
    toolbarContainer.classList.remove('flex');
    emptyState.classList.remove('hidden');
    copyResultsBtn.classList.add('hidden');
    resultsContainer.innerHTML = '';
    return;
  }

  statTotal.textContent = summary.total;
  statValid.textContent = summary.valid;
  statInvalid.textContent = summary.invalid;
  statSplit.textContent = `${summary.cin} / ${summary.llpin}`;

  summarySection.classList.remove('hidden');
  summarySection.classList.add('grid');
  emptyState.classList.add('hidden');
  copyResultsBtn.classList.remove('hidden');

  renderFilteredResults();
}

function buildExportRows() {
  const header = ['ID', 'Type', 'Status', 'Duplicate', 'State/RoC', 'Year', 'Company Type', 'NIC Sector', 'Details / Errors'];
  const rows = currentResults.map((r) => [
    r.normalized || r.raw,
    r.type,
    r.isValid ? 'VALID' : 'INVALID',
    r.isDuplicate ? `YES (x${r.duplicateCount})` : 'NO',
    r.decoded?.stateCode ? `${r.decoded.stateCode} (${r.decoded.stateName})` : '',
    r.decoded?.year ?? '',
    r.decoded?.companyTypeLabel ?? '',
    r.decoded?.nicSector ?? '',
    r.isValid ? 'OK' : r.errors.map((e) => e.message).join(' | '),
  ]);
  return [header, ...rows];
}

function downloadCsv() {
  const rows = buildExportRows();
  const csv = rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    )
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cin-llpin-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('CSV audit report downloaded');
}

async function copyTsv() {
  const rows = buildExportRows();
  const tsv = rows.map((row) => row.join('\t')).join('\n');
  try {
    await navigator.clipboard.writeText(tsv);
    showToast('Copied TSV to clipboard (paste into Excel / Sheets)');
  } catch {
    showToast('Clipboard copy failed', 'error');
  }
}

checkBtn?.addEventListener('click', () => {
  activeFilter = 'ALL';
  activeStateFilter = null;
  runValidation();
});

idInput?.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    activeFilter = 'ALL';
    activeStateFilter = null;
    runValidation();
  }
});

clearBtn?.addEventListener('click', () => {
  idInput.value = '';
  currentResults = [];
  activeFilter = 'ALL';
  activeStateFilter = null;
  runValidation();
  idInput.focus();
  showToast('Cleared all inputs', 'info');
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = SAMPLE_PRESETS[btn.dataset.sample];
    if (!preset) return;
    idInput.value = preset.values.join('\n');
    activeFilter = 'ALL';
    activeStateFilter = null;
    runValidation();
    showToast(`Loaded "${preset.label}" sample`, 'info');
  });
});

insightsContainer.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-state-filter]');
  if (!pill) return;
  const code = pill.dataset.stateFilter;
  activeStateFilter = !code || activeStateFilter === code ? null : code;
  renderFilteredResults();
});

toolbarContainer.addEventListener('click', (e) => {
  const filterBtn = e.target.closest('[data-filter]');
  if (filterBtn) {
    activeFilter = filterBtn.dataset.filter;
    renderFilteredResults();
    return;
  }

  const exportBtn = e.target.closest('[data-export]');
  if (!exportBtn) return;
  const mode = exportBtn.dataset.export;
  if (mode === 'csv') downloadCsv();
  if (mode === 'tsv') copyTsv();
  if (mode === 'print') window.print();
});

resultsContainer?.addEventListener('mouseover', updateAnatomyTooltip);
resultsContainer?.addEventListener('focusin', updateAnatomyTooltip);
resultsContainer?.addEventListener('click', (e) => {
  const seg = e.target.closest('.anatomy-seg');
  if (seg) {
    updateAnatomyTooltip(e);
    return;
  }

  const modalBtn = e.target.closest('[data-open-modal-index]');
  if (modalBtn) {
    const target = currentResults[Number(modalBtn.dataset.openModalIndex)];
    if (target) openSegmentModal(target);
    return;
  }

  const fixBtn = e.target.closest('[data-apply-fix-index]');
  if (fixBtn) {
    const idx = Number(fixBtn.dataset.applyFixIndex);
    const target = currentResults[idx];
    if (!target?.suggestion) return;
    const fixedVal = target.suggestion.value;
    const updatedValues = currentResults.map((item, i) =>
      i === idx ? fixedVal : item.normalized || item.raw
    );
    idInput.value = updatedValues.join('\n');
    runValidation();
    showToast(`Applied OCR fix → ${fixedVal}`);
  }
});

function updateAnatomyTooltip(e) {
  const seg = e.target.closest('.anatomy-seg');
  if (!seg) return;
  const tooltip = seg.closest('.cin-anatomy')?.querySelector('.anatomy-tooltip');
  if (!tooltip) return;
  const { segLabel, segPos, segValue, segDesc } = seg.dataset;
  tooltip.innerHTML = `<strong class="text-slate-900">${escapeHtml(segLabel)}</strong> <span class="text-slate-400">(${escapeHtml(segPos)})</span>: <span class="font-mono font-semibold text-indigo-700">${escapeHtml(segValue)}</span> &mdash; ${escapeHtml(segDesc)}`;
}

copyResultsBtn?.addEventListener('click', async () => {
  if (!currentResults.length) return;
  const lines = currentResults.map((r) => {
    const dupTag = r.isDuplicate ? ` [DUP x${r.duplicateCount}]` : '';
    if (r.isValid) {
      const detail =
        r.type === 'CIN'
          ? `${r.decoded.stateName} | ${r.decoded.year} | ${r.decoded.companyTypeLabel}`
          : 'Valid LLPIN';
      return `[VALID]${dupTag} ${r.normalized} (${r.type}) — ${detail}`;
    }
    const fixNote = r.suggestion ? ` | Suggested: ${r.suggestion.value}` : '';
    return `[INVALID]${dupTag} ${r.normalized || r.raw} (${r.type}) — ${r.errors.map((e) => e.message).join(' ')}${fixNote}`;
  });
  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('Summary copied to clipboard');
  } catch {
    showToast('Copy failed', 'error');
  }
});

if (inputCard) {
  inputCard.classList.add('drop-zone');
  let dragDepth = 0;

  inputCard.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth += 1;
    inputCard.classList.add('is-dragover');
  });

  inputCard.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  inputCard.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) inputCard.classList.remove('is-dragover');
  });

  inputCard.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    inputCard.classList.remove('is-dragover');

    const file = e.dataTransfer?.files?.[0];
    if (!file) return;

    const isAllowed =
      /\.(txt|csv)$/i.test(file.name) ||
      file.type === 'text/plain' ||
      file.type === 'text/csv';
    if (!isAllowed) {
      showToast('Please drop a .txt or .csv file', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '').trim();
      if (!content) return;
      idInput.value = content;
      activeFilter = 'ALL';
      activeStateFilter = null;
      runValidation();
      showToast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  });
}
