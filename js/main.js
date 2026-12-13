/* App wiring: state, tabs (Content, Design, Check), editor and design events, live preview,
   pagination, the PDF and LaTeX exports and LaTeX import. */
(function () {
	const V = window.Vitae;

	const TIP_KEY = 'vitae.printTipSeen';

	const $ = (id) => document.getElementById(id);
	const editorEl = $('panel-content');
	const designEl = $('panel-design');
	const checkEl = $('panel-check');
	const checkCountEl = $('check-count');
	const bannerEl = $('limit-banner');
	const cvEl = $('cv');
	const paperEl = $('paper');
	const frameEl = $('paper-frame');
	const guidesEl = $('guides');
	const pageCountEl = $('page-count');
	const saveStateEl = $('save-state');

	const draft = V.loadDraft();
	let cv = draft || V.emptyCV();
	const ui = { open: new Set(), addKind: 'experience', tab: 'content', pages: 1, over: false };

	/* ---------- path helpers ---------- */
	const parts = (path) => path.split('.');
	const resolve = (keys) => keys.reduce((o, k) => o[k], cv);
	function locate(path) {
		const k = parts(path);
		return { parent: resolve(k.slice(0, -1)), key: k[k.length - 1] };
	}

	/* ---------- rendering ---------- */
	function renderEditor(focusPath) {
		comboOpen = null;
		editorEl.innerHTML = V.renderEditor(cv, ui);
		$('add-kind').value = ui.addKind;
		applyLimitState();
		if (focusPath) {
			const el = editorEl.querySelector(`[data-path="${focusPath}"]`);
			if (el) {
				el.focus();
				el.scrollIntoView({ block: 'nearest' });
			}
		}
	}

	function renderDesign(focus) {
		designEl.innerHTML = V.renderDesign(cv);
		if (focus) {
			const el = designEl.querySelector(focus);
			if (el) el.focus();
		}
	}

	let previewQueued = false;
	function renderPreview() {
		if (previewQueued) return;
		previewQueued = true;
		requestAnimationFrame(() => {
			previewQueued = false;
			applySettings();
			cvEl.innerHTML = V.renderCV(cv);
			layoutPreview();
		});
	}

	const margins = () => V.format(cv.settings.format).margins || V.DEFAULT_MARGINS;

	function applySettings() {
		const s = cv.settings;
		const m = margins();
		cvEl.dataset.format = s.format;
		cvEl.style.setProperty('--accent', s.accent);
		cvEl.style.fontFamily = V.fontStack(s.font);
		cvEl.style.fontSize = s.fontSize + 'pt';
		$('page-rule').textContent = `@page { size: ${V.PAPERS[s.paper].css}; margin: ${m.v}mm ${m.h}mm; }`;
	}

	let pxPerMm = 0;
	function measureMm() {
		const probe = document.createElement('div');
		probe.style.cssText = 'position:absolute;visibility:hidden;width:100mm;height:0';
		document.body.appendChild(probe);
		pxPerMm = probe.getBoundingClientRect().width / 100;
		probe.remove();
	}

	/* Predict where the printed pages break. Blocks marked break-inside: avoid move whole to the next
	   page, like the browser does when printing; a block taller than a page is split at the page edge. */
	function pageBreaks(perPage) {
		const atoms = cvEl.querySelectorAll(':scope > header, :scope > section > .keep, :scope > section > .entry');
		const origin = cvEl.offsetTop;
		const breaks = [];
		let start = 0;
		for (const a of atoms) {
			const top = a.offsetTop - origin;
			const bottom = top + a.offsetHeight;
			if (bottom - start <= perPage) continue;
			if (top > start + 1 && bottom - top <= perPage) {
				start = top;
				breaks.push(start);
			} else {
				while (bottom - start > perPage) {
					start += perPage;
					breaks.push(start);
				}
			}
		}
		return breaks;
	}

	/* Size the sheet like real paper, mark page breaks and the page limit, and scale it to fit. */
	function layoutPreview() {
		if (!pxPerMm) measureMm();
		const paper = V.PAPERS[cv.settings.paper];
		const m = margins();
		paperEl.style.width = paper.w + 'mm';
		paperEl.style.padding = `${m.v}mm ${m.h}mm`;

		const perPage = (paper.h - 2 * m.v) * pxPerMm;
		const top = m.v * pxPerMm;
		const breaks = pageBreaks(perPage);
		const pages = breaks.length + 1;
		const limit = cv.settings.pageLimit;
		const lastStart = breaks.length ? breaks[breaks.length - 1] : 0;
		paperEl.style.minHeight = 2 * top + lastStart + perPage + 'px';

		ui.pages = pages;
		ui.over = Boolean(limit && pages > limit);
		const count = pages === 1 ? '1 page' : `${pages} pages`;
		pageCountEl.textContent = limit ? `${count} of ${limit} allowed` : count;
		pageCountEl.classList.toggle('over', ui.over);
		applyLimitState();

		const pane = frameEl.parentElement;
		const avail = pane.clientWidth - parseFloat(getComputedStyle(pane).paddingLeft) * 2;
		const scale = Math.min(1, avail / paperEl.offsetWidth);
		paperEl.style.transform = `scale(${scale})`;
		frameEl.style.width = paperEl.offsetWidth * scale + 'px';
		frameEl.style.height = paperEl.offsetHeight * scale + 'px';

		// Guides sit outside the scaled sheet so their labels stay readable at any zoom.
		let guides = '';
		breaks.forEach((y, i) => {
			const page = i + 2;
			const at = (top + y) * scale;
			const past = limit && page > limit;
			if (limit && page === limit + 1) guides += `<div class="overflow" style="top:${at}px"></div>`;
			guides += `<div class="guide${past ? ' limit' : ''}" style="top:${at}px"><span>${past ? `Page ${page}, over the limit` : `Page ${page}`}</span></div>`;
		});
		guidesEl.innerHTML = guides;
	}

	/* Past the page limit: pause every "add" control and say why. */
	function applyLimitState() {
		const limit = cv.settings.pageLimit;
		for (const b of editorEl.querySelectorAll('[data-action="add"], [data-action="add-section"]')) {
			b.disabled = ui.over;
			b.title = ui.over ? 'Paused: the CV is past its page limit' : '';
		}
		bannerEl.hidden = !ui.over;
		if (ui.over) {
			bannerEl.innerHTML = `<strong>Your CV runs to ${ui.pages} pages, past its ${limit}-page limit.</strong> Adding is paused until you shorten it. You can also raise the limit or use a smaller text size in <button type="button" class="link" data-goto="design">Design</button>.`;
		}
	}

	/* ---------- saving ---------- */
	let saveTimer = null;
	let saveNote = ''; // said once, with the next save (e.g. where an import came from)
	function saveNow() {
		clearTimeout(saveTimer);
		saveTimer = null;
		const ok = V.saveDraft(cv);
		saveStateEl.textContent = ok ? saveNote || 'Draft saved in this browser' : 'This browser blocked saving, so changes will be lost on reload';
		saveNote = '';
		saveStateEl.classList.toggle('error', !ok);
	}
	function scheduleSave() {
		saveStateEl.textContent = 'Saving…';
		clearTimeout(saveTimer);
		saveTimer = setTimeout(saveNow, 400);
	}
	function changed(opts) {
		renderPreview();
		scheduleSave();
		updateCheckCount();
		if (!(opts && opts.skipFile)) fileSave.changed();
	}

	/* ---------- autosave to a .tex file ---------- */
	const fileStatusEl = $('file-save');
	const fileSave = V.createFileSave({ text: () => V.toLatex(cv), fileName: () => V.latexFileName(cv), onChange: renderFileStatus });
	const LINKED = new Set(['on', 'saving', 'conflict', 'error', 'resume', 'offer']);

	function renderFileStatus(st) {
		const name = `<strong>${V.esc(st.name)}</strong>`;
		const btn = (action, label, title = '') => `<button type="button" class="link" data-file="${action}"${title ? ` title="${V.esc(title)}"` : ''}>${label}</button>`;
		const time = st.savedAt ? st.savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
		const parts = {
			unsupported: btn('help', 'Autosave to a file'),
			off: btn('start', 'Autosave to a file', 'Keep a .tex file on your computer updated as you edit'),
			offer: btn('resume', `Autosave to ${name}`, 'Keep saving your changes into the file you imported'),
			resume: btn('resume', `Resume autosave to ${name}`) + btn('stop', 'Forget it'),
			on: `<span>Autosaving to ${name}${time ? `, saved ${time}` : ''}</span>${btn('stop', 'Stop')}`,
			saving: `<span>Saving to ${name}…</span>${btn('stop', 'Stop')}`,
			conflict: `<span class="warn">${name} was changed outside Vitae.</span>${btn('take', 'Load those changes')}${btn('overwrite', 'Keep Vitae’s version')}`,
			error: `<span class="warn">Couldn’t save to ${name}: ${V.esc(st.error)}.</span>${btn('start', 'Choose a file')}${btn('stop', 'Stop')}`,
		}[st.mode];
		fileStatusEl.innerHTML = parts || '';
		fileStatusEl.dataset.mode = st.mode;
	}

	fileStatusEl.addEventListener('click', async (e) => {
		const b = e.target.closest('[data-file]');
		if (!b) return;
		const action = b.dataset.file;
		if (action === 'start') fileSave.start();
		else if (action === 'resume') fileSave.resume();
		else if (action === 'stop') fileSave.stop();
		else if (action === 'help') $('autosave-help').showModal();
		else if (action === 'overwrite') {
			if (confirm(`Overwrite “${fileSave.state.name}” with the CV in Vitae? The changes made to it outside Vitae will be lost.`)) fileSave.overwrite();
		} else if (action === 'take') {
			const content = fileSave.state.outside;
			if (await importSource(content, fileSave.state.name, { fromLinkedFile: true })) fileSave.takeOutside();
		}
	});
	$('autosave-download').addEventListener('click', () => {
		$('autosave-help').close();
		$('latex-download').click();
	});

	/* The Check tab shows how many things are worth fixing. */
	function updateCheckCount() {
		const n = V.checkCount(cv);
		checkCountEl.hidden = !n;
		checkCountEl.textContent = n;
		checkCountEl.title = n === 1 ? '1 thing worth fixing' : `${n} things worth fixing`;
	}

	/* ---------- tabs ---------- */
	const TABS = ['content', 'design', 'check'];
	function showTab(tab, focusPath) {
		ui.tab = tab;
		for (const b of document.querySelectorAll('[role="tab"]')) {
			const on = b.dataset.tab === tab;
			b.setAttribute('aria-selected', on);
			b.tabIndex = on ? 0 : -1;
		}
		editorEl.hidden = tab !== 'content';
		designEl.hidden = tab !== 'design';
		checkEl.hidden = tab !== 'check';
		$('editor').scrollTop = 0;
		if (tab === 'content') renderEditor(focusPath);
		else if (tab === 'design') renderDesign();
		else checkEl.innerHTML = V.renderCheck(cv);
	}
	$('tabs').addEventListener('click', (e) => {
		const b = e.target.closest('[role="tab"]');
		if (b) showTab(b.dataset.tab);
	});
	$('tabs').addEventListener('keydown', (e) => {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		const step = e.key === 'ArrowRight' ? 1 : TABS.length - 1;
		const next = TABS[(TABS.indexOf(ui.tab) + step) % TABS.length];
		showTab(next);
		document.querySelector(`[role="tab"][data-tab="${next}"]`).focus();
	});
	bannerEl.addEventListener('click', (e) => {
		if (e.target.closest('[data-goto="design"]')) showTab('design');
	});

	/* ---------- suggestion lists (combo boxes) ---------- */
	let comboOpen = null; // { wrap, input, button, menu }

	function closeCombo(focusInput) {
		if (!comboOpen) return;
		const { input, button, menu } = comboOpen;
		comboOpen = null;
		menu.remove();
		button.setAttribute('aria-expanded', 'false');
		if (focusInput) input.focus();
	}

	function openCombo(button) {
		closeCombo();
		const wrap = button.parentElement;
		const input = wrap.querySelector('input');
		const menu = document.createElement('ul');
		menu.className = 'combo-menu';
		menu.setAttribute('role', 'listbox');
		menu.setAttribute('aria-label', input.getAttribute('aria-label') || (input.labels[0] && input.labels[0].textContent) || 'Suggestions');
		menu.innerHTML = V.DATALISTS[button.dataset.combo]
			.map((v) => `<li role="option" tabindex="-1" aria-selected="${v === input.value.trim()}">${V.esc(v)}</li>`)
			.join('');
		wrap.appendChild(menu);
		button.setAttribute('aria-expanded', 'true');
		comboOpen = { wrap, input, button, menu };
		const current = menu.querySelector('[aria-selected="true"]') || menu.firstElementChild;
		current.focus({ preventScroll: true });
		current.scrollIntoView({ block: 'nearest' });
	}

	function pickCombo(li) {
		const { input } = comboOpen;
		input.value = li.textContent;
		closeCombo(true);
		input.dispatchEvent(new Event('input', { bubbles: true }));
	}

	editorEl.addEventListener('click', (e) => {
		const button = e.target.closest('.combo-btn');
		if (button) {
			if (comboOpen && comboOpen.button === button) closeCombo(true);
			else openCombo(button);
			return;
		}
		const li = e.target.closest('.combo-menu [role="option"]');
		if (li && comboOpen) pickCombo(li);
	});

	editorEl.addEventListener('keydown', (e) => {
		if (!comboOpen || !comboOpen.menu.contains(e.target)) {
			// Alt+Down or Down in an empty combo field opens the list too.
			const input = e.target.closest('.combo input');
			if (input && e.key === 'ArrowDown' && (e.altKey || !input.value)) {
				e.preventDefault();
				openCombo(input.parentElement.querySelector('.combo-btn'));
			}
			return;
		}
		const items = [...comboOpen.menu.children];
		const i = items.indexOf(document.activeElement);
		const go = (j) => items[Math.max(0, Math.min(items.length - 1, j))].focus();
		if (e.key === 'ArrowDown') go(i + 1);
		else if (e.key === 'ArrowUp') go(i - 1);
		else if (e.key === 'Home') go(0);
		else if (e.key === 'End') go(items.length - 1);
		else if (e.key === 'Enter' || e.key === ' ') pickCombo(items[i]);
		else if (e.key === 'Escape') closeCombo(true);
		else if (e.key === 'Tab') return closeCombo();
		else return;
		e.preventDefault();
	});

	// Close when clicking or focusing anywhere else.
	document.addEventListener('pointerdown', (e) => {
		if (comboOpen && !comboOpen.wrap.contains(e.target)) closeCombo();
	});
	editorEl.addEventListener('focusout', (e) => {
		if (comboOpen && e.relatedTarget && !comboOpen.wrap.contains(e.relatedTarget)) closeCombo();
	});

	/* ---------- check tab events ---------- */
	checkEl.addEventListener('click', (e) => {
		const b = e.target.closest('button');
		if (!b) return;
		if (b.dataset.check) {
			const target = V.checkTarget(cv, b.dataset.check);
			if (!target) return;
			target.open.forEach((id) => ui.open.add(id));
			showTab('content', target.focus);
		} else if (b.dataset.addKind) {
			ui.addKind = b.dataset.addKind;
			showTab('content');
			const add = editorEl.querySelector('[data-action="add-section"]');
			if (add && !add.disabled) add.click();
		} else if (b.dataset.goto === 'design') showTab('design');
	});

	/* ---------- content tab events ---------- */
	editorEl.addEventListener('input', (e) => {
		const el = e.target;
		if (el.id === 'add-kind') {
			ui.addKind = el.value;
			return;
		}
		const path = el.dataset.path;
		if (!path) return;
		const { parent, key } = locate(path);
		parent[key] = el.dataset.kind === 'lines' ? el.value.split('\n') : el.value;

		// Keep the collapsed-row label in step with what's typed.
		const owner = path.match(/^(sections\.\d+(?:\.items\.\d+)?)\./);
		const label = owner && editorEl.querySelector(`[data-label-for="${owner[1]}"]`);
		if (label) {
			const obj = resolve(parts(owner[1]));
			const text = 'kind' in obj ? obj.title.trim() : V.entryTitle(obj) || obj.org.trim();
			label.textContent = text || label.dataset.fallback;
		}
		changed();
	});

	/* After adding to a list, focus the new item's first field. */
	function firstField(listPath, what) {
		if (what === 'contact') return '';
		if (what === 'pair' || what === 'extra') return '.label';
		const section = resolve(parts(listPath).slice(0, 2));
		return '.' + V.kind(section.kind).fields[0].key;
	}

	editorEl.addEventListener('click', (e) => {
		const b = e.target.closest('[data-action]');
		if (!b || !editorEl.contains(b)) return;
		e.preventDefault(); // buttons sit inside <summary>; don't toggle it
		const { action, path, kind } = b.dataset;
		let focus = null;

		if (action === 'add-section') {
			const s = V.makeSection(ui.addKind);
			cv.sections.push(s);
			ui.open.add(s.id);
			if (s.items) ui.open.add(s.items[0].id);
			focus = `sections.${cv.sections.length - 1}.title`;
		} else if (action === 'add') {
			const list = resolve(parts(path));
			const item = V.make(kind);
			list.push(item);
			if (item.id) ui.open.add(item.id);
			focus = `${path}.${list.length - 1}${firstField(path, kind)}`;
		} else {
			const { parent, key } = locate(path);
			const i = Number(key);
			if (action === 'remove') {
				const target = parent[i];
				const blank = /^sections\.\d+$/.test(path) ? V.isBlankSection(target) : V.isBlank(target);
				const label = editorEl.querySelector(`[data-label-for="${path}"]`);
				const what = b.getAttribute('aria-label').replace(/^Remove /, '');
				if (!blank && !confirm(label ? `Remove “${label.textContent}”?` : `Remove this ${what}? It has content.`)) return;
				parent.splice(i, 1);
			} else {
				const j = action === 'up' ? i - 1 : i + 1;
				if (j < 0 || j >= parent.length) return;
				[parent[i], parent[j]] = [parent[j], parent[i]];
			}
		}
		renderEditor(focus);
		if (action === 'up' || action === 'down') {
			const movedPath = path.replace(/\d+$/, (n) => (action === 'up' ? n - 1 : +n + 1));
			const moved = editorEl.querySelector(`[data-action="${action}"][data-path="${movedPath}"]`);
			if (moved && !moved.disabled) moved.focus();
		}
		changed();
	});

	editorEl.addEventListener(
		'toggle',
		(e) => {
			const key = e.target.dataset && e.target.dataset.key;
			if (!key) return;
			if (e.target.open) ui.open.add(key);
			else ui.open.delete(key);
		},
		true
	);

	/* ---------- design tab events ---------- */
	const NUMERIC = new Set(['fontSize', 'pageLimit']);

	designEl.addEventListener('change', (e) => {
		const el = e.target;
		const s = cv.settings;
		if (el.id === 'accent-custom') {
			s.accent = el.value;
		} else if (el.type === 'radio') {
			const value = NUMERIC.has(el.name) ? Number(el.value) : el.value;
			if (el.name === 'format') Object.assign(s, V.format(value).defaults);
			s[el.name] = value;
		} else return;
		renderDesign(el.id === 'accent-custom' ? '#accent-custom' : `input[name="${el.name}"][value="${el.value}"]`);
		changed();
	});
	// Live color while the picker is open; the panel re-renders on "change" once it closes.
	designEl.addEventListener('input', (e) => {
		if (e.target.id !== 'accent-custom') return;
		cv.settings.accent = e.target.value;
		changed();
	});

	/* ---------- toolbar ---------- */
	function replaceCV(next, question) {
		if (V.hasContent(cv) && !confirm(question)) return;
		// A different CV must never be autosaved into the linked file.
		if (LINKED.has(fileSave.state.mode)) fileSave.stop();
		next.settings = cv.settings;
		cv = next;
		ui.open.clear();
		showTab('content');
		changed();
	}
	$('btn-new').addEventListener('click', () => replaceCV(V.emptyCV(), 'Start a blank CV? The CV you are editing will be replaced.'));
	$('btn-example').addEventListener('click', () => replaceCV(V.sampleCV(), 'Load the example CV? The CV you are editing will be replaced.'));

	/* ---------- PDF export ---------- */
	const tipDialog = $('print-tip');
	const tipSeen = () => {
		try {
			return Boolean(localStorage.getItem(TIP_KEY));
		} catch (e) {
			return false;
		}
	};

	async function printNow() {
		if (saveTimer) saveNow();
		if (document.fonts && document.fonts.ready) await document.fonts.ready;
		window.print();
	}

	$('btn-pdf').addEventListener('click', () => {
		if (ui.over && !confirm(`Your CV runs to ${ui.pages} pages, past its ${cv.settings.pageLimit}-page limit. Export it anyway?`)) return;
		if (tipSeen() || typeof tipDialog.showModal !== 'function') printNow();
		else tipDialog.showModal();
	});
	tipDialog.addEventListener('close', () => {
		if (tipDialog.returnValue !== 'print') return;
		if ($('tip-dismiss').checked) {
			try {
				localStorage.setItem(TIP_KEY, '1');
			} catch (e) {}
		}
		printNow();
	});

	/* ---------- LaTeX export ---------- */
	const latexDialog = $('latex-dialog');

	$('btn-latex').addEventListener('click', () => {
		if (saveTimer) saveNow();
		latexDialog.showModal();
	});

	$('latex-download').addEventListener('click', () => {
		const blob = new Blob([V.toLatex(cv)], { type: 'application/x-tex' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = V.latexFileName(cv);
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		latexDialog.close();
	});

	/* Overleaf's "open a snippet" endpoint: a form POST, opened in a new tab. */
	$('latex-overleaf').addEventListener('click', () => {
		const form = document.createElement('form');
		form.method = 'POST';
		form.action = 'https://www.overleaf.com/docs';
		form.target = '_blank';
		const fields = { encoded_snip: encodeURIComponent(V.toLatex(cv)), snip_name: V.latexFileName(cv), engine: 'pdflatex' };
		for (const [name, value] of Object.entries(fields)) {
			const input = document.createElement('input');
			input.type = 'hidden';
			input.name = name;
			input.value = value;
			form.appendChild(input);
		}
		document.body.appendChild(form);
		form.submit();
		form.remove();
		latexDialog.close();
	});

	/* ---------- LaTeX import ---------- */
	const importDialog = $('import-dialog');
	const importText = $('import-text');
	const importError = $('import-error');

	function showImportStart() {
		$('import-start').hidden = false;
		$('import-done').hidden = true;
		importError.hidden = true;
	}

	$('btn-import').addEventListener('click', () => {
		showImportStart();
		importDialog.showModal();
	});
	// Chrome and Edge open the file with a handle, so it can be autosaved to afterwards.
	$('import-choose').addEventListener('click', async () => {
		if (typeof window.showOpenFilePicker !== 'function') return $('import-file').click();
		let picked;
		try {
			picked = await V.openTexFile();
		} catch (err) {
			return; // the picker was closed
		}
		importFile(picked.file, picked.handle);
	});

	async function importFile(file, handle) {
		if (!file) return;
		if (file.size > 2 * 1024 * 1024) return importFailed(`“${file.name}” is ${Math.round(file.size / 1024 / 1024)} MB. A LaTeX CV is a small text file; check that you picked the .tex file.`);
		importSource(await file.text(), file.name, { handle });
	}
	$('import-file').addEventListener('change', (e) => {
		importFile(e.target.files[0]);
		e.target.value = ''; // picking the same file again still triggers change
	});
	$('import-paste').addEventListener('click', () => importSource(importText.value, ''));

	function importFailed(message) {
		if (!importDialog.open) importDialog.showModal();
		showImportStart();
		importError.textContent = message;
		importError.hidden = false;
	}

	/* Read the LaTeX, replace the CV (after asking, if there's one), then report what happened.
	   opts.handle: the file it came from (Chrome, Edge), which can then be autosaved to.
	   opts.fromLinkedFile: re-reading the autosaved file after it changed elsewhere.
	   Returns true when the CV was replaced. */
	async function importSource(source, fileName, opts = {}) {
		let result;
		try {
			result = V.fromLatex(source);
		} catch (err) {
			importFailed(err.message);
			return false;
		}
		const what = fileName ? `“${fileName}”` : 'the pasted LaTeX';
		const question = opts.fromLinkedFile
			? `Load the changes made to ${what} outside Vitae? They replace the CV you are editing.`
			: `Replace the CV you are editing with the one in ${what}? The current one will be lost unless you exported it.`;
		if (V.hasContent(cv) && !confirm(question)) return false;
		saveNote = `Imported from ${what} and saved in this browser`;

		// Autosave: keep it on for the same file; never write this CV into a different one.
		if (!opts.fromLinkedFile && LINKED.has(fileSave.state.mode)) {
			const same = opts.handle && result.vitae && (await fileSave.isSameFile(opts.handle).catch(() => false));
			if (same) fileSave.synced(source);
			else fileSave.stop();
		}
		if (opts.handle && result.vitae && !LINKED.has(fileSave.state.mode)) fileSave.offer(opts.handle, source);

		const next = result.cv;
		if (!result.hasSettings) next.settings = cv.settings;
		cv = next;
		ui.open.clear();
		showTab('content');
		changed({ skipFile: true }); // the file already holds this CV
		importText.value = '';

		const who = cv.name.trim() ? `${cv.name.trim()}’s CV` : 'The CV';
		const n = cv.sections.length;
		const design = result.hasSettings ? `, with its design (${V.format(cv.settings.format).name}, ${V.font(cv.settings.font).name})` : '';
		$('import-summary').textContent = `${who} was imported from ${what}: ${n} ${n === 1 ? 'section' : 'sections'}${design}.`;
		$('import-notes').innerHTML = result.notes.map((t) => `<li>${V.esc(t)}</li>`).join('');
		if (result.vitae && !result.notes.length) {
			if (importDialog.open) importDialog.close();
			return true;
		}
		$('import-start').hidden = true;
		$('import-done').hidden = false;
		if (!importDialog.open) importDialog.showModal();
		return true;
	}

	/* Drop a .tex file anywhere on the page. */
	const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
	window.addEventListener('dragover', (e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		e.dataTransfer.dropEffect = 'copy';
		document.body.classList.add('dropping');
	});
	window.addEventListener('dragleave', (e) => {
		if (!e.relatedTarget) document.body.classList.remove('dropping');
	});
	window.addEventListener('drop', (e) => {
		document.body.classList.remove('dropping');
		if (!hasFiles(e)) return;
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		const item = e.dataTransfer.items && e.dataTransfer.items[0];
		const handlePromise = item && typeof item.getAsFileSystemHandle === 'function' ? item.getAsFileSystemHandle().catch(() => null) : null;
		if (file && /\.pdf$/i.test(file.name)) return importFailed('This is a PDF. Vitae imports the LaTeX source instead: the .tex file, or the code copied from Overleaf’s editor.');
		(handlePromise || Promise.resolve(null)).then((h) => importFile(file, h && h.kind === 'file' ? h : null));
	});

	/* The browser names the PDF after the page title. */
	let pageTitle = document.title;
	window.addEventListener('beforeprint', () => {
		pageTitle = document.title;
		document.title = V.pdfMeta(cv).title;
	});
	window.addEventListener('afterprint', () => {
		document.title = pageTitle;
	});

	/* ---------- boot ---------- */
	const relayout = () => requestAnimationFrame(layoutPreview);
	window.addEventListener('resize', relayout);
	window.addEventListener('pagehide', () => {
		if (saveTimer) saveNow();
		fileSave.flush();
	});
	if (document.fonts) {
		document.fonts.ready.then(relayout);
		document.fonts.addEventListener('loadingdone', relayout);
	}
	V.loadFormatStyles(relayout);

	showTab('content');
	renderPreview();
	updateCheckCount();
	renderFileStatus(fileSave.state);
	fileSave.restore();
	saveStateEl.textContent = draft ? 'Draft restored from this browser' : '';
})();
