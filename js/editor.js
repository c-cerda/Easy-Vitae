/* Builds the Content tab. Every input carries data-path, the location of its value in the CV object. */
(function () {
	const V = (window.Vitae = window.Vitae || {});
	const esc = V.esc;

	const fid = (path) => 'f_' + path.replace(/\./g, '_');
	const options = (list, value) => list.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('');

	function btn(action, path, label, symbol, cls = '', disabled = false) {
		return `<button type="button" class="icon ${cls}" data-action="${action}" data-path="${path}" aria-label="${esc(label)}" title="${esc(label)}"${disabled ? ' disabled' : ''}>${symbol}</button>`;
	}

	const controls = (path, i, n, what) =>
		`<span class="controls">${btn('up', path, `Move ${what} up`, '↑', '', i === 0)}${btn('down', path, `Move ${what} down`, '↓', '', i === n - 1)}${btn('remove', path, `Remove ${what}`, '×', 'danger')}</span>`;

	const addBtn = (path, kind, label) =>
		`<button type="button" class="btn add" data-action="add" data-path="${path}" data-kind="${kind}">${esc(label)}</button>`;

	/* Everything starts collapsed; ui.open holds the blocks the user has opened (or just added). */
	const openAttr = (id, ui) => (ui.open.has(id) ? ' open' : '');

	/* A text field with suggestions: type anything, or open the list with the arrow button.
	   (The datalist alone only shows options once you type, and hides those not matching the value.) */
	const CHEVRON = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
	const combo = (list, attrs, value) =>
		`<div class="combo"><input type="text" ${attrs} list="dl-${list}" value="${esc(value)}" autocomplete="off"><button type="button" class="combo-btn" data-combo="${list}" aria-label="Show suggestions" aria-haspopup="listbox" aria-expanded="false" title="Show suggestions">${CHEVRON}</button></div>`;

	/* One labelled control, driven by a field definition from kinds.js. */
	function field(def, path, value) {
		const id = fid(path);
		const common = `id="${id}" data-path="${path}" placeholder="${esc(def.placeholder || '')}"`;
		let control;
		switch (def.input) {
			case 'textarea':
				control = `<textarea ${common} rows="${def.rows || 3}">${esc(value)}</textarea>`;
				break;
			case 'lines':
				control = `<textarea ${common} rows="${def.rows || 4}" data-kind="lines">${esc(value.join('\n'))}</textarea>`;
				break;
			case 'combo':
				control = combo(def.list, common, value);
				break;
			case 'select':
				control = `<select id="${id}" data-path="${path}">${options(def.options, value)}</select>`;
				break;
			default:
				control = `<input type="text" ${common} value="${esc(value)}">`;
		}
		const hint = def.hint ? `<p class="hint">${def.hint}</p>` : '';
		return `<div class="field${def.half ? ' half' : ''}"><label for="${id}">${def.label}</label>${control}${hint}</div>`;
	}

	/* "Your own fields" in Flexible entries: label/value rows. */
	function extraFields(def, path, list) {
		const rows = list
			.map(
				(x, i) => `<div class="pair-row">
				<input type="text" data-path="${path}.${i}.label" value="${esc(x.label)}" placeholder="Label" aria-label="Field ${i + 1} label">
				<input type="text" data-path="${path}.${i}.value" value="${esc(x.value)}" placeholder="Value" aria-label="Field ${i + 1} value">
				${controls(`${path}.${i}`, i, list.length, 'field')}
			</div>`
			)
			.join('');
		return `<div class="field"><span class="field-label">${def.label}</span>${rows}${addBtn(path, 'extra', '+ Add field')}<p class="hint">${def.hint}</p></div>`;
	}

	function entryEditor(e, kind, p, j, n, ui) {
		const fallback = 'New ' + kind.item;
		const body = kind.fields.map((def) => (def.input === 'extra' ? extraFields(def, `${p}.extra`, e.extra) : field(def, `${p}.${def.key}`, e[def.key]))).join('');
		return `<details class="ed-entry" data-key="${e.id}"${openAttr(e.id, ui)}>
			<summary><span class="ed-label" data-label-for="${p}" data-fallback="${esc(fallback)}">${esc(V.entryTitle(e) || e.org.trim() || fallback)}</span>${controls(p, j, n, kind.item)}</summary>
			<div class="ed-body fields">${body}</div>
		</details>`;
	}

	function pairEditor(item, kind, p, j, n) {
		const value = kind.valueList
			? combo(kind.valueList, `data-path="${p}.value" placeholder="${esc(kind.value[1])}" aria-label="${kind.value[0]} ${j + 1}"`, item.value)
			: `<textarea data-path="${p}.value" rows="2" placeholder="${esc(kind.value[1])}" aria-label="${kind.value[0]} ${j + 1}">${esc(item.value)}</textarea>`;
		return `<div class="pair-row">
			<input type="text" data-path="${p}.label" value="${esc(item.label)}" placeholder="${esc(kind.label[1])}" aria-label="${kind.label[0]} ${j + 1}">
			${value}
			${controls(p, j, n, kind.item)}
		</div>`;
	}

	/* Per-section presentation: heading style override and content layout. */
	function sectionOptions(s, p, settings) {
		const headings = [['', `Default (${V.headingName(settings.heading)})`], ...V.HEADINGS];
		let h = `<div class="field half"><label for="${fid(p + '.heading')}">Heading style</label><select id="${fid(p + '.heading')}" data-path="${p}.heading">${options(headings, s.heading)}</select></div>`;
		const layouts = [...V.LAYOUTS[s.type]];
		if (layouts.length) {
			const name = (layouts.find((l) => l[0] === V.layoutFor(s.kind, settings.format)) || layouts[0])[1];
			layouts.unshift(['', `Default (${name})`]);
			h += `<div class="field half"><label for="${fid(p + '.layout')}">Layout</label><select id="${fid(p + '.layout')}" data-path="${p}.layout">${options(layouts, s.layout)}</select></div>`;
		}
		return `<div class="fields section-options">${h}</div>`;
	}

	function sectionEditor(s, i, n, cv, ui) {
		const p = `sections.${i}`;
		const kind = V.kind(s.kind);
		let body = `<div class="fields">${field({ label: 'Section title', placeholder: kind.title || 'e.g. Leadership' }, `${p}.title`, s.title)}</div>`;
		body += sectionOptions(s, p, cv.settings);
		if (s.type === 'text') {
			body += field({ label: 'Text', input: 'textarea', rows: 6, placeholder: kind.placeholder, hint: 'A blank line starts a new paragraph.' }, `${p}.text`, s.text);
		} else if (s.type === 'pairs') {
			body += `<div class="pairs-head"><span>${kind.label[0]}</span><span>${kind.value[0]}</span></div>`;
			body += s.items.map((it, j) => pairEditor(it, kind, `${p}.items.${j}`, j, s.items.length)).join('');
			body += addBtn(`${p}.items`, 'pair', `+ Add ${kind.item}`);
		} else {
			body += s.items.map((it, j) => entryEditor(it, kind, `${p}.items.${j}`, j, s.items.length, ui)).join('');
			body += addBtn(`${p}.items`, 'entry', `+ Add ${kind.item}`);
		}
		return `<details class="ed-section" data-key="${s.id}"${openAttr(s.id, ui)}>
			<summary>
				<span class="ed-label" data-label-for="${p}" data-fallback="Untitled section">${esc(s.title.trim() || 'Untitled section')}</span>
				${s.title.trim().toLowerCase() === kind.name.toLowerCase() ? '' : `<span class="ed-type">${kind.name}</span>`}
				${controls(p, i, n, 'section')}
			</summary>
			<div class="ed-body">${body}</div>
		</details>`;
	}

	const datalists = () =>
		Object.entries(V.DATALISTS)
			.map(([id, list]) => `<datalist id="dl-${id}">${list.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`)
			.join('');

	const kindPicker = () =>
		V.KIND_GROUPS.map(([group, ids]) => `<optgroup label="${group}">${ids.map((id) => `<option value="${id}">${V.KINDS[id].name}</option>`).join('')}</optgroup>`).join('');

	V.renderEditor = function (cv, ui) {
		const contact = cv.contact
			.map(
				(c, i) => `<div class="contact-row">
				<input type="text" data-path="contact.${i}" value="${esc(c)}" placeholder="Email, phone, city or website" aria-label="Contact line ${i + 1}">
				${controls(`contact.${i}`, i, cv.contact.length, 'contact line')}
			</div>`
			)
			.join('');

		return `${datalists()}
		<details class="ed-section" data-key="header"${openAttr('header', ui)}>
			<summary><span class="ed-label">Name and contact</span></summary>
			<div class="ed-body">
				${field({ label: 'Full name', placeholder: 'Your name' }, 'name', cv.name)}
				${field({ label: 'Headline', placeholder: 'Optional, e.g. Embedded Systems Engineer' }, 'headline', cv.headline)}
				<div class="field"><span class="field-label">Contact</span>${contact}
					${addBtn('contact', 'contact', '+ Add contact line')}
					<p class="hint">Emails, phone numbers and web addresses become links in the PDF.</p>
				</div>
			</div>
		</details>
		${cv.sections.map((s, i) => sectionEditor(s, i, cv.sections.length, cv, ui)).join('')}
		<div class="ed-add">
			<label class="field-label" for="add-kind">Add a section</label>
			<div class="ed-add-row">
				<select id="add-kind">${kindPicker()}</select>
				<button type="button" class="btn" data-action="add-section">Add section</button>
			</div>
			<p class="hint">Text can use <code>**bold**</code>, <code>*italic*</code> and <code>[link text](https://example.com)</code>. Empty fields are left out of the CV.</p>
		</div>`;
	};
})();
