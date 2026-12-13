/* The Check tab: how well software that screens CVs (and people) can read this one, plus the PDF's
   properties. Everything is worked out from the CV itself; nothing leaves the browser.

   V.pdfMeta(cv)   title, author, subject and keywords for the PDF (the LaTeX export writes all four;
                   a browser can only set the title, from the page title at print time)
   V.checkCV(cv)   { fix: [...], consider: [...], passed: [...] }; each issue has text and a target
                   ({ open: [editor block ids], focus: data-path }) for its Edit button
   V.renderCheck(cv)  the tab's HTML */
(function () {
	const V = (window.Vitae = window.Vitae || {});
	const esc = V.esc;

	/* Markup-free text: [text](url) keeps the text, **bold** and *italic* lose their stars. */
	const plain = (s) =>
		String(s || '')
			.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1')
			.replace(/\*\*([^*]+)\*\*/g, '$1')
			.replace(/\*([^*\s][^*]*)\*/g, '$1')
			.replace(/\s+/g, ' ')
			.trim();

	// Emoji, pictographs, private-use icon fonts and rating dots; © ® ™ are fine.
	const SYMBOL = /(?![©®™])[\p{Extended_Pictographic}\u{E000}-\u{F8FF}★☆●○◉◯]/u;
	const SYMBOLS = new RegExp(SYMBOL.source, 'gu');

	const filled = (cv, kind) => cv.sections.filter((s) => s.kind === kind && !V.isBlankSection(s));

	V.pdfMeta = function (cv) {
		const name = plain(cv.name);
		const seen = new Set();
		const keywords = [];
		const add = (k) => {
			k = plain(k.replace(SYMBOLS, '')).replace(/^and\s+/i, '');
			if (k && k.length <= 40 && !seen.has(k.toLowerCase()) && keywords.length < 30) {
				seen.add(k.toLowerCase());
				keywords.push(k);
			}
		};
		for (const s of filled(cv, 'skills')) for (const p of s.items) p.value.split(/[,;•|\n]/).forEach(add);
		for (const s of filled(cv, 'languages')) for (const p of s.items) add(p.label);
		return { title: name ? `${name} CV` : 'CV', author: name, subject: plain(cv.headline) || (name ? 'Curriculum vitae' : ''), keywords };
	};

	/* ---------- the checks ---------- */

	/* Words a section title should contain for screening software to know what the section is. */
	const TITLE_WORDS = {
		profile: ['profile', 'summary', 'about', 'objective', 'statement', 'overview'],
		experience: ['experience', 'employment', 'work', 'career'],
		education: ['education', 'academic', 'qualification', 'studies', 'training'],
		projects: ['project', 'portfolio'],
		skills: ['skill', 'competenc', 'technolog', 'tools', 'expertise', 'stack'],
		languages: ['language'],
		certifications: ['certif', 'licen', 'course', 'training', 'credential'],
		awards: ['award', 'honor', 'honour', 'achievement', 'prize', 'distinction'],
		volunteering: ['volunteer', 'community', 'leadership', 'activities', 'service', 'extracurricular'],
		publications: ['publication', 'paper', 'research', 'talk', 'presentation'],
		interests: ['interest', 'hobbies', 'hobby'],
	};
	const DATED = new Set(['experience', 'education', 'volunteering']);
	const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s/i;
	const NUMERIC_DATE = /\b\d{1,2}\s*[/.-]\s*(19|20)\d{2}\b/;
	const YEAR = /\b(19|20)\d{2}\b/;
	const ONGOING = /\b(present|current|now|ongoing|today)\b/i;
	const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

	const quote = (s, n = 48) => {
		s = plain(s);
		return '“' + (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s) + '”';
	};

	V.checkCV = function (cv) {
		const fix = [];
		const consider = [];
		const passed = [];
		const header = (focus) => ({ open: ['header'], focus });

		/* Header */
		const contacts = cv.contact.map((c) => c.trim());
		const lastContact = contacts.length ? `contact.${contacts.length - 1}` : 'name';
		if (!cv.name.trim()) fix.push({ text: 'Add your name. It is the first thing software reads to know whose CV this is.', target: header('name') });
		const hasEmail = contacts.some((c) => V.EMAIL.test(c) || /\bmailto:/i.test(c));
		const hasPhone = contacts.some((c) => V.PHONE.test(c) && /\d{3}/.test(c));
		if (!hasEmail) fix.push({ text: 'Add an email address to the contact lines. Screening software looks for one there, and recruiters reply by email.', target: header(lastContact) });
		if (!hasPhone) consider.push({ text: 'Add a phone number. Many application systems expect one and leave the field empty without it.', target: header(lastContact) });
		if (cv.name.trim() && hasEmail) passed.push(hasPhone ? 'Name, email and phone are at the top' : 'Name and email are at the top');

		/* Links whose address isn't printed: a pasted or scanned copy keeps only the words. */
		const hidden = [];
		const scanLinks = (text, target) => {
			for (const m of String(text || '').matchAll(LINK)) {
				const href = V.linkHref(m[2]);
				if (href && V.bareUrl(m[1].trim()) !== V.bareUrl(m[2])) hidden.push({ label: m[1], target });
			}
		};
		contacts.forEach((c, i) => scanLinks(c, header(`contact.${i}`)));

		/* Symbols and emoji */
		const symbols = [];
		const scanSymbols = (text, target, where) => {
			const m = String(text || '').match(SYMBOL);
			if (m) symbols.push({ char: m[0], where, target });
		};
		scanSymbols(cv.name, header('name'), 'your name');
		scanSymbols(cv.headline, header('headline'), 'the headline');
		contacts.forEach((c, i) => scanSymbols(c, header(`contact.${i}`), 'the contact lines'));

		/* Sections */
		const odd = [];
		let datesOk = 0;
		const styles = { named: [], numeric: [] };
		cv.sections.forEach((s, i) => {
			if (V.isBlankSection(s)) return;
			const at = (focus, entryId) => ({ open: entryId ? [s.id, entryId] : [s.id], focus });
			const p = `sections.${i}`;
			const title = s.title.trim();
			const where = title ? `“${plain(title)}”` : 'an untitled section';

			if (!title) fix.push({ text: 'Give this section a title. Software uses section titles to know what each part of the CV is.', target: at(`${p}.title`) });
			else if (TITLE_WORDS[s.kind] && !TITLE_WORDS[s.kind].some((w) => title.toLowerCase().includes(w)))
				odd.push({ title, kind: s.kind, target: at(`${p}.title`) });

			scanSymbols(s.title, at(`${p}.title`), where);
			if (s.type === 'text') {
				scanLinks(s.text, at(`${p}.text`));
				scanSymbols(s.text, at(`${p}.text`), where);
				return;
			}
			s.items.forEach((it, j) => {
				const q = `${p}.items.${j}`;
				if (s.type === 'pairs') {
					scanLinks(it.label + ' ' + it.value, at(`${q}.value`));
					scanSymbols(it.label + ' ' + it.value, at(`${q}.value`), where);
					return;
				}
				if (V.isBlank(it)) return;
				const name = V.entryTitle(it) || it.org.trim();
				const e = (field) => at(`${q}.${field}`, it.id);
				for (const key of ['title', 'subtitle', 'org', 'location', 'degree', 'field', 'description', 'gpa', 'coursework']) {
					if (it[key] === undefined) continue;
					scanLinks(it[key], e(key));
					scanSymbols(it[key], e(key), where);
				}
				it.bullets.forEach((b) => {
					scanLinks(b, e('bullets'));
					scanSymbols(b, e('bullets'), where);
				});
				it.extra.forEach((x, k) => {
					scanLinks(x.value, e(`extra.${k}.value`));
					scanSymbols(x.label + ' ' + x.value, e(`extra.${k}.value`), where);
				});

				if (s.kind === 'experience' || s.kind === 'volunteering') {
					if (!it.title.trim()) fix.push({ text: `Add the role for ${quote(name || 'this entry')} in ${where}. Software matches job titles against the job you apply for.`, target: e('title') });
					if (!it.org.trim()) consider.push({ text: `Add the organization for ${quote(name || 'this entry')} in ${where}.`, target: e('org') });
				}
				if (s.kind === 'education' && !it.org.trim()) consider.push({ text: `Add the school for ${quote(name || 'this entry')}.`, target: e('org') });

				const date = it.date.trim();
				if (DATED.has(s.kind)) {
					if (!date) fix.push({ text: `Add dates to ${quote(name || 'this entry')} in ${where}. Software works out your years of experience from them.`, target: e('date') });
					else if (!YEAR.test(date) && !ONGOING.test(date)) fix.push({ text: `Write a year in the date ${quote(date)} for ${quote(name || 'this entry')}, for example Mar 2023 – Present.`, target: e('date') });
					else datesOk++;
				}
				if (date && NUMERIC_DATE.test(date)) styles.numeric.push(e('date'));
				else if (date && MONTH.test(date + ' ')) styles.named.push(e('date'));
			});
		});

		if (odd.length) {
			for (const o of odd)
				fix.push({
					text: `Rename the section ${quote(o.title)} to a usual title such as ${V.KINDS[o.kind].title}. Screening software looks for standard section names.`,
					target: o.target,
				});
		} else passed.push('Section titles are ones screening software recognizes');

		if (styles.named.length && styles.numeric.length)
			consider.push({ text: 'Write every date the same way: some use month names (Mar 2023) and others numbers (03/2023).', target: styles.numeric[0] });
		if (datesOk && !fix.some((f) => /date|year/i.test(f.text))) passed.push('Every job and degree has dates with a year');

		for (const h of hidden.slice(0, 3))
			consider.push({ text: `The link ${quote(h.label)} hides its address. A printed or pasted copy, and some software, only gets the words: write the address itself, such as github.com/you.`, target: h.target });
		if (!hidden.length) passed.push('Links show their address');

		for (const sy of symbols.slice(0, 3))
			fix.push({ text: `Replace “${sy.char}” in ${sy.where} with words. Symbols and emoji often come out garbled or disappear when software reads the PDF.`, target: sy.target });
		if (!symbols.length) passed.push('No emoji or symbols that scan badly');

		/* Sections software expects */
		const any = (...kinds) => kinds.some((k) => filled(cv, k).length);
		if (!any('experience', 'volunteering', 'projects')) consider.push({ text: 'Add an Experience section, or Projects if you are starting out.', target: null, add: 'experience' });
		if (!any('education')) consider.push({ text: 'Add an Education section. Most application systems have fields for it.', target: null, add: 'education' });
		if (!any('skills')) consider.push({ text: 'Add a Skills section that lists skills as plain words. Software matches them against the job description.', target: null, add: 'skills' });

		/* For the people reading it */
		if (cv.settings.fontSize < 10) consider.push({ text: `Text at ${cv.settings.fontSize} pt is small for many readers. 10 pt or more is easier to read.`, target: null, design: true });

		return { fix, consider, passed };
	};

	/* ---------- the tab ---------- */

	function issue(it, i, cls) {
		let action = '';
		if (it.target) action = `<button type="button" class="link" data-check="${cls}-${i}">Edit</button>`;
		else if (it.add) action = `<button type="button" class="link" data-add-kind="${it.add}">Add</button>`;
		else if (it.design) action = `<button type="button" class="link" data-goto="design">Design</button>`;
		return `<li class="ck ck-${cls}"><span>${esc(it.text)}</span>${action}</li>`;
	}

	V.renderCheck = function (cv) {
		const r = V.checkCV(cv);
		const m = V.pdfMeta(cv);
		const list = (items, cls) => `<ul class="ck-list">${items.map((it, i) => issue(it, i, cls)).join('')}</ul>`;
		const summary = !r.fix.length && !r.consider.length ? 'Nothing to fix. Software should read this CV without trouble.' : '';
		const row = (label, value, empty) => `<div class="ck-meta-row"><dt>${label}</dt><dd>${value ? esc(value) : `<span class="ck-empty">${empty}</span>`}</dd></div>`;

		return `<div class="check-panel">
			<section class="d-group">
				<h2 class="ck-title">Readability</h2>
				<p class="hint">Many employers run CVs through software that pulls out your details before a person sees them. These checks look for what trips it up.</p>
				${summary ? `<p class="ck-ok-all">${summary}</p>` : ''}
				${r.fix.length ? `<h3 class="ck-head">Worth fixing</h3>${list(r.fix, 'fix')}` : ''}
				${r.consider.length ? `<h3 class="ck-head">Suggestions</h3>${list(r.consider, 'consider')}` : ''}
				${r.passed.length ? `<h3 class="ck-head">Looks good</h3><ul class="ck-list">${r.passed.map((t) => `<li class="ck ck-pass"><span>${esc(t)}</span></li>`).join('')}</ul>` : ''}
				<p class="hint">Both exports keep your words as real text in reading order, in one column, so software can copy them out.</p>
			</section>
			<section class="d-group">
				<h2 class="ck-title">PDF properties</h2>
				<p class="hint">Stored inside the PDF file and shown in its document properties. Filled in from your CV.</p>
				<dl class="ck-meta">
					${row('Title', m.title)}
					${row('Author', m.author, 'Add your name')}
					${row('Subject', m.subject, 'Add a headline')}
					${row('Keywords', m.keywords.join(', '), 'Taken from your Skills and Languages sections')}
				</dl>
				<p class="hint">The LaTeX export writes all four. A PDF saved from the browser gets the title only, because browsers don't let a page set the others.</p>
			</section>
		</div>`;
	};

	/* Issues in the order renderCheck numbers them, for the Edit buttons. */
	V.checkTarget = function (cv, ref) {
		const [cls, i] = ref.split('-');
		const r = V.checkCV(cv);
		const it = (cls === 'fix' ? r.fix : r.consider)[Number(i)];
		return it && it.target;
	};

	V.checkCount = (cv) => V.checkCV(cv).fix.length;
})();
