/* LaTeX import.

   V.fromLatex(source) -> { cv, vitae, notes }
     vitae: true when the file was written by Vitae's LaTeX export. Those files come back exactly,
            design included (the \cvsettings line), even after hand edits to the content.
     Other LaTeX CVs (article-based, résumé templates, moderncv, awesome-cv...) are read best-effort:
     sections, entries, bullets and skills, with no design.
     notes: things worth telling the person (skipped commands, guesses).
   Throws an Error with a readable message when there is nothing to import.

   Text comes back in the editor's own markup: **bold**, *italic*, [text](url). */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	/* ---------- reading TeX ---------- */

	/* Remove comments: from an unescaped % to the end of the line, with the line break. */
	const stripComments = (src) => src.replace(/(^|[^\\])((?:\\\\)*)%[^\n]*\n?[ \t]*/gm, '$1$2');

	class Reader {
		constructor(s) {
			this.s = s;
			this.i = 0;
		}
		end() {
			return this.i >= this.s.length;
		}
		get c() {
			return this.s[this.i];
		}
		skipSpace() {
			while (!this.end() && /\s/.test(this.c)) this.i++;
		}
		/* A control sequence at \: its name (letters, or one other character). */
		command() {
			this.i++; // the backslash
			const m = /^[a-zA-Z@]+\*?/.exec(this.s.slice(this.i, this.i + 64));
			if (m) {
				this.i += m[0].length;
				return m[0];
			}
			return this.s[this.i++] || '';
		}
		/* Balanced content between open/close, starting at open. Escaped braces don't count. */
		balanced(open, close) {
			let depth = 0;
			const start = this.i + 1;
			for (; this.i < this.s.length; this.i++) {
				const ch = this.s[this.i];
				if (ch === '\\') this.i++;
				else if (ch === open) depth++;
				else if (ch === close && --depth === 0) return this.s.slice(start, this.i++);
			}
			return this.s.slice(start);
		}
		/* {argument} after optional spaces, or null. */
		group() {
			const at = this.i;
			this.skipSpace();
			if (this.c === '{') return this.balanced('{', '}');
			this.i = at;
			return null;
		}
		/* [optional argument] after optional spaces, or null. */
		optional() {
			const at = this.i;
			this.skipSpace();
			if (this.c === '[') return this.balanced('[', ']');
			this.i = at;
			return null;
		}
		/* Every {argument} that follows (with [options] between them skipped). */
		groups(max = 9) {
			const out = [];
			while (out.length < max) {
				this.optional();
				const g = this.group();
				if (g === null) break;
				out.push(g);
			}
			return out;
		}
	}

	/* ---------- TeX to editor text ---------- */

	const SYMBOLS = {
		textbackslash: '\\', textasciicircum: '^', textasciitilde: '~', textrightarrow: '→', textleftarrow: '←',
		rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', approx: '≈', leq: '≤', le: '≤', geq: '≥', ge: '≥',
		times: '×', checkmark: '✓', star: '★', bigstar: '★', ldots: '…', dots: '…', textellipsis: '…', cdots: '…',
		textbullet: '•', bullet: '•', cdot: '·', textperiodcentered: '·', textbar: '|', vert: '|', mid: '|',
		textemdash: '—', textendash: '–', textquoteright: '’', textquoteleft: '‘', textquotedblleft: '“',
		textquotedblright: '”', S: '§', LaTeX: 'LaTeX', TeX: 'TeX', textregistered: '®', texttrademark: '™',
		copyright: '©', textcopyright: '©', euro: '€', texteuro: '€', pounds: '£', textsterling: '£',
		textdegree: '°', pm: '±', sim: '~', textdollar: '$', textasciigrave: '`', textquotesingle: "'", textunderscore: '_', textpercent: '%',
		ss: 'ß', ae: 'æ', AE: 'Æ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', i: 'ı', l: 'ł', L: 'Ł',
		quad: ' ', qquad: ' ', enspace: ' ', hfill: '\t', hfil: '\t', dotfill: '\t', space: ' ', newline: '\n', linebreak: '\n',
		par: '\n\n', item: '\n', cr: '\n', enskip: ' ', cdotp: '·',
	};
	const ESCAPED = '{}$&#_%';
	const BOLD = new Set(['textbf']);
	const ITALIC = new Set(['textit', 'emph', 'textsl']);
	// Text commands and how many {arguments} each takes; the text is in the last one.
	const ARITY = {
		textbf: 1, textit: 1, emph: 1, textsl: 1, underline: 1, uline: 1, textsc: 1, textup: 1, textrm: 1, textsf: 1,
		texttt: 1, textnormal: 1, textmd: 1, mbox: 1, hbox: 1, text: 1, MakeUppercase: 1, MakeLowercase: 1, uppercase: 1,
		lowercase: 1, centerline: 1, leftline: 1, rightline: 1, fbox: 1, footnote: 1, makebox: 1, framebox: 1,
		textcolor: 2, colorbox: 2, hyperlink: 2, parbox: 2,
		// Switches: no argument; what follows keeps going
		small: 0, large: 0, Large: 0, LARGE: 0, huge: 0, Huge: 0, footnotesize: 0, scriptsize: 0, tiny: 0, normalsize: 0,
		scshape: 0, bfseries: 0, itshape: 0, upshape: 0, mdseries: 0, sffamily: 0, rmfamily: 0, ttfamily: 0, bf: 0, it: 0, em: 0,
		centering: 0, raggedright: 0, raggedleft: 0, noindent: 0, indent: 0, medskip: 0, smallskip: 0, bigskip: 0, newpage: 0, clearpage: 0,
	};
	// Commands whose arguments are not text at all.
	const DROP_ARGS = {
		hspace: 1, 'hspace*': 1, vspace: 1, 'vspace*': 1, color: 1, fontsize: 2, setlength: 2, addtolength: 2,
		includegraphics: 1, label: 1, ref: 1, phantom: 1, hphantom: 1, vphantom: 1, rule: 2, raisebox: 1,
		pagestyle: 1, thispagestyle: 1, setcounter: 2, definecolor: 3, faIcon: 1, icon: 1, usepackage: 1,
		input: 1, newgeometry: 1, geometry: 1, titleformat: 5, setlist: 1, fontfamily: 1, selectfont: 0,
	};
	// Accents written as commands: \'e, \"o, \~n, \^a, \`a, \c{c}.
	const ACCENTS = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇', c: '̧', v: '̌', u: '̆', H: '̋', r: '̊' };

	/* \href{url}{text}: the editor's markup, or the bare text when it already says where it goes. */
	function link(url, text) {
		url = url.replace(/\\string~/g, '~').replace(/\\([%#&_~])/g, '$1').trim();
		text = text.trim();
		if (!url) return text;
		const target = url.replace(/^(mailto|tel):/i, '');
		if (!text || text === target || V.bareUrl(text) === V.bareUrl(url) || V.linkHref(text) === url) return text || V.bareUrl(url);
		if (/^mailto:/i.test(url) && V.EMAIL.test(target)) return text.includes('@') ? text : `[${text}](${url})`;
		if (/^tel:/i.test(url)) return text;
		return `[${text}](${url})`;
	}

	const wrap = (mark, inner) => (inner.trim() ? mark + inner + mark : inner);

	function convert(src) {
		const r = new Reader(src);
		let out = '';
		while (!r.end()) {
			const ch = r.c;
			if (ch === '\\') out += command(r);
			else if (ch === '{') out += convert(r.balanced('{', '}'));
			else if (ch === '}') r.i++;
			else if (ch === '$') {
				const double = r.s[r.i + 1] === '$';
				const close = double ? '$$' : '$';
				r.i += close.length;
				let j = r.i;
				while (j < r.s.length && !(r.s.startsWith(close, j) && r.s[j - 1] !== '\\')) j++;
				out += convert(r.s.slice(r.i, j)).replace(/[\^_]/g, '');
				r.i = j + close.length;
			} else if (ch === '~') {
				out += ' ';
				r.i++;
			} else if (r.s.startsWith('---', r.i)) {
				out += '—';
				r.i += 3;
			} else if (r.s.startsWith('--', r.i)) {
				out += '–';
				r.i += 2;
			} else if (r.s.startsWith('``', r.i)) {
				out += '“';
				r.i += 2;
			} else if (r.s.startsWith("''", r.i)) {
				out += '”';
				r.i += 2;
			} else if (ch === '&') {
				out += '\t'; // a table column: the caller decides
				r.i++;
			} else {
				out += ch;
				r.i++;
			}
		}
		return out;
	}

	/* One control sequence (the reader is at its backslash) as text. */
	function command(r) {
		const name = r.command();
		if (ESCAPED.includes(name)) return name;
		if (name === '\\') {
			r.optional();
			return '\n';
		}
		if (name === ' ' || name === ',' || name === ';' || name === ':') return ' ';
		if (name === '-' || name === '/' || name === '@' || name === '!') return '';
		if (ACCENTS[name] && !/^[a-zA-Z]{2}/.test(name + 'x')) {
			// \'e or \'{e}
			const g = r.group();
			const base = g !== null ? convert(g) : r.s[r.i++] || '';
			return (base + ACCENTS[name]).normalize('NFC');
		}
		if (ACCENTS[name] && (name === 'c' || name === 'v' || name === 'u' || name === 'H' || name === 'r') && /\s*\{/.test(r.s.slice(r.i, r.i + 3))) {
			return (convert(r.group()) + ACCENTS[name]).normalize('NFC');
		}
		if (name in SYMBOLS) {
			if (/^[a-zA-Z]/.test(name)) {
				// A control word eats the spaces after it, and an empty {} ends it.
				if (r.s.startsWith('{}', r.i)) r.i += 2;
				else if (name !== 'item' && name !== 'par') r.skipSpace();
			}
			if (name === 'item') r.optional();
			return SYMBOLS[name];
		}
		if (name in DROP_ARGS) {
			r.optional();
			for (let k = 0; k < DROP_ARGS[name]; k++) r.group();
			r.optional();
			return name === 'hspace' || name === 'hspace*' ? ' ' : '';
		}
		if (/^fa[A-Z]/.test(name)) return ''; // Font Awesome icons
		if (name === 'href') {
			const url = r.group() || '';
			return link(url, convert(r.group() || ''));
		}
		if (name === 'url' || name === 'nolinkurl') return link(r.group() || '', '');
		if (name === 'begin' || name === 'end') {
			const env = r.group() || '';
			if (name === 'begin') {
				if (env === 'tabular' || env === 'array') r.optional(), r.group();
				else if (/^tabular[xy*]$|^tabulary$/.test(env)) r.group(), r.optional(), r.group();
				else if (env === 'minipage') r.optional(), r.group();
				else r.optional();
			}
			return '\n';
		}
		if (name in ARITY) {
			const args = [];
			for (let k = 0; k < ARITY[name]; k++) {
				r.optional();
				const g = r.group();
				if (g === null) break;
				args.push(g);
			}
			if (!ARITY[name]) {
				r.skipSpace();
				return '';
			}
			const inner = args.length ? convert(args[args.length - 1]) : '';
			if (BOLD.has(name)) return wrap('**', inner);
			if (ITALIC.has(name)) return wrap('*', inner);
			return inner;
		}
		const args = r.groups();
		if (!args.length) {
			if (/^[a-zA-Z]/.test(name)) r.skipSpace();
			return ''; // \small, \centering, \bfseries, unknown switches
		}
		return args.map(convert).join(' ');
	}

	/* One-line field text. */
	const line = (tex) => convert(tex).replace(/\s+/g, ' ').trim();
	/* Paragraph text: blank lines stay paragraph breaks. */
	const paragraphs = (tex) =>
		convert(tex)
			.split(/\n[ \t]*\n/)
			.map((p) => p.replace(/\s+/g, ' ').trim())
			.filter(Boolean)
			.join('\n\n');
	const unmark = (t) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\s][^*]*)\*/g, '$1').trim();

	/* key=value, key=value */
	function keyvals(s) {
		const out = {};
		for (const part of String(s || '').split(',')) {
			const m = /^\s*([^=\s]+)\s*=\s*(.*?)\s*$/.exec(part);
			if (m) out[m[1]] = m[2].replace(/^\{(.*)\}$/, '$1');
		}
		return out;
	}

	function documentBody(src) {
		const b = src.search(/\\begin\s*\{document\}/);
		const e = src.search(/\\end\s*\{document\}/);
		if (b < 0) return { preamble: '', body: src };
		return { preamble: src.slice(0, b), body: src.slice(src.indexOf('}', b) + 1, e > b ? e : undefined) };
	}

	/* A note per distinct skipped command, with a count. */
	function noteBook() {
		const counts = new Map();
		const notes = [];
		return {
			skip(what) {
				counts.set(what, (counts.get(what) || 0) + 1);
			},
			add(text) {
				notes.push(text);
			},
			list() {
				const skipped = [...counts].map(([w, n]) => `${w}${n > 1 ? ` (${n} times)` : ''}`);
				if (skipped.length) notes.push(`Skipped what Vitae doesn't use: ${skipped.slice(0, 8).join(', ')}${skipped.length > 8 ? ', and more' : ''}.`);
				return notes;
			},
		};
	}

	/* ---------- files written by Vitae ---------- */

	const ENTRY_FIELDS = {
		entrytitle: 'title', entrysubtitle: 'subtitle', entryorg: 'org', entrylocation: 'location', entrydate: 'date',
		entrydegree: 'degree', entrystudy: 'field', entrystatus: 'status', entrygpa: 'gpa', entrycoursework: 'coursework',
	};

	function readSettings(src) {
		const m = /\\cvsettings\s*\{([^{}]*=[^{}]*)\}/.exec(src);
		if (!m) return null;
		const k = keyvals(m[1]);
		return {
			format: k.format,
			font: k.font,
			fontSize: Number(k.size),
			heading: k.headings,
			paper: k.paper,
			pageLimit: Number(k.pagelimit),
			accent: /^[0-9a-f]{6}$/i.test(k.accent || '') ? '#' + k.accent.toLowerCase() : undefined,
		};
	}

	function parseVitae(body, notes) {
		const cv = { name: '', headline: '', contact: [], sections: [] };
		const r = new Reader(body);
		let sec = null;
		let entry = null;

		const finishSection = () => {
			if (!sec) return;
			const shape = sec.text.length ? 'text' : sec.pairs.length ? 'pairs' : 'entries';
			let kind = V.KINDS[sec.kind] ? sec.kind : '';
			if (kind && V.KINDS[kind].type !== shape && (sec.text.length || sec.pairs.length || sec.entries.length)) {
				notes.add(`The section “${unmark(sec.title) || 'untitled'}” says kind=${sec.kind} but holds other content, so it became a different kind.`);
				kind = '';
			}
			if (!kind) {
				const guess = V.kindFromTitle(sec.title);
				kind = guess && V.KINDS[guess].type === shape ? guess : { text: 'profile', pairs: 'skills', entries: 'flexible' }[shape];
			}
			cv.sections.push({
				kind,
				title: sec.title,
				heading: sec.heading,
				layout: sec.layout,
				text: sec.text.join('\n\n'),
				items: shape === 'pairs' ? sec.pairs : sec.entries,
			});
			sec = null;
		};

		while (true) {
			r.skipSpace();
			if (r.end()) break;
			if (r.c !== '\\') {
				const next = r.s.indexOf('\\', r.i);
				const stray = r.s.slice(r.i, next < 0 ? undefined : next).trim();
				if (stray && stray !== '}' && stray !== '{') notes.skip(`text outside any field (“${stray.slice(0, 30)}${stray.length > 30 ? '…' : ''}”)`);
				r.i = next < 0 ? r.s.length : next;
				continue;
			}
			const name = r.command();
			if (name === 'begin' || name === 'end') {
				const env = (r.group() || '').trim();
				if (env === 'cvsection') {
					if (name === 'begin') {
						finishSection();
						const opts = keyvals(r.optional());
						sec = { kind: opts.kind || '', heading: opts.heading || '', layout: opts.layout || '', title: line(r.group() || ''), text: [], pairs: [], entries: [] };
					} else finishSection();
				} else if (env === 'cventry') {
					if (name === 'begin') entry = { bullets: [], extra: [] };
					else if (entry) {
						if (sec) sec.entries.push(entry);
						else notes.skip('an entry outside any section');
						entry = null;
					}
				} else if (env !== 'cvlist' && env !== 'document') notes.skip(`the ${env} environment`);
				continue;
			}
			if (entry && (ENTRY_FIELDS[name] || /^entry(link|description|custom|item)$/.test(name))) {
				if (ENTRY_FIELDS[name]) entry[ENTRY_FIELDS[name]] = line(r.group() || '');
				else if (name === 'entrylink') {
					const url = (r.group() || '').replace(/\\string~/g, '~').replace(/\\([%#&_~])/g, '$1').trim();
					const text = line(r.group() || '');
					entry.link = !url || V.bareUrl(url) === text ? text : url;
				} else if (name === 'entrydescription') entry.description = paragraphs(r.group() || '');
				else if (name === 'entrycustom') entry.extra.push({ label: line(r.group() || ''), value: line(r.group() || '') });
				else entry.bullets.push(line(r.group() || ''));
				continue;
			}
			if (name === 'cvname') cv.name = line(r.group() || '');
			else if (name === 'cvheadline') cv.headline = line(r.group() || '');
			else if (name === 'cvcontact') {
				const c = line(r.group() || '');
				if (c) cv.contact.push(c);
			} else if (name === 'cvtext' && sec) sec.text.push(paragraphs(r.group() || ''));
			else if (name === 'cvpair' && sec) sec.pairs.push({ label: line(r.group() || ''), value: line(r.group() || '') });
			else if (name === 'makecvheader') continue;
			else {
				r.groups();
				if (/^[a-zA-Z]/.test(name) && !/^(vspace|hspace|newpage|clearpage|pagebreak|noindent|par|medskip|smallskip|bigskip)\*?$/.test(name)) notes.skip(`\\${name}`);
			}
		}
		finishSection();
		return cv;
	}

	/* ---------- other LaTeX CVs ---------- */

	const DATE = /\b(19|20)\d{2}\b|\b(present|current|now|today|expected|ongoing)\b/i;
	const isDate = (t) => t.length <= 40 && DATE.test(t) && !/[.!?]$/.test(t);
	const isPlace = (t) =>
		(/^(remote|online|hybrid)$/i.test(t) || (/^[A-Z][^,\d]{1,30},\s*[A-Z][\w .'-]{1,30}$/.test(t) && !/\b(inc|llc|ltd|corp|co|gmbh|s\.?a)\.?$/i.test(t))) && !isDate(t);
	const isDegree = (t) =>
		/\b(bachelor|master|doctor|ph\.?\s?d|b\.?\s?sc?|m\.?\s?sc?|b\.?\s?a|m\.?\s?a|b\.?\s?eng|m\.?\s?eng|mba|diploma|degree|associate|licenciatura|high school|certificate|minor|major)\b/i.test(t);

	// Commands that start a section, and ones that start an entry title inside one.
	const SECTION_CMD = /^(section|cvsection|chapter|part)\*?$/;
	const SUBSECTION_CMD = /^(subsection|subsubsection|cvsubsection|paragraph)\*?$/;
	// Formatting commands: part of running text, never an entry by themselves.
	const INLINE = new Set([
		...BOLD, ...ITALIC, 'textcolor', 'colorbox', 'hyperlink', 'href', 'url', 'underline', 'uline', 'textsc', 'textup', 'textrm', 'textsf',
		'texttt', 'textnormal', 'textmd', 'mbox', 'hbox', 'makebox', 'text', 'MakeUppercase', 'MakeLowercase', 'uppercase', 'lowercase',
		'small', 'large', 'Large', 'LARGE', 'huge', 'Huge', 'footnotesize', 'scriptsize', 'tiny', 'normalsize', 'scshape', 'bfseries', 'itshape',
		'centerline', 'leftline', 'rightline', 'sffamily', 'rmfamily', 'ttfamily', 'fbox', 'framebox', 'parbox', 'raisebox', 'footnote',
	]);
	const WRAPPERS = new Set(['small', 'large', 'Large', 'LARGE', 'huge', 'Huge', 'footnotesize', 'scriptsize', 'tiny', 'normalsize', 'centerline', 'mbox']);

	/* Find \name{..}{..} anywhere (moderncv and awesome-cv keep personal data in the preamble). */
	function find(src, name, n = 1) {
		const re = new RegExp('\\\\' + name + '(?![a-zA-Z@])', 'g');
		let m;
		while ((m = re.exec(src))) {
			if (/\\(re|provide)?newcommand\*?\s*\{?\s*$|\\def\s*$|\\let\s*$/.test(src.slice(Math.max(0, m.index - 24), m.index))) continue;
			const r = new Reader(src);
			r.i = m.index + m[0].length;
			const opt = r.optional();
			const args = [];
			for (let k = 0; k < n; k++) {
				const g = r.group();
				if (g === null) break;
				args.push(g);
			}
			if (args.length) return { opt, args };
		}
		return null;
	}

	/* Split the body into the part before the first section and each section's title and content. */
	function splitSections(body) {
		const r = new Reader(body);
		const cuts = [];
		while (!r.end()) {
			if (r.c === '\\') {
				const at = r.i;
				const name = r.command();
				if (SECTION_CMD.test(name)) {
					r.optional();
					const title = r.group();
					if (title !== null) cuts.push({ at, end: r.i, title });
				}
			} else if (r.c === '{' || r.c === '}') r.i++;
			else r.i++;
		}
		const head = cuts.length ? body.slice(0, cuts[0].at) : body;
		const sections = cuts.map((c, k) => ({ title: line(c.title), body: body.slice(c.end, k + 1 < cuts.length ? cuts[k + 1].at : undefined) }));
		return { head, sections };
	}

	/* Top-level pieces of a section: entries (commands with several arguments), list items, subheadings and text. */
	function pieces(src, out = []) {
		const r = new Reader(src);
		let text = '';
		const flush = () => {
			if (text.trim()) out.push({ type: 'text', tex: text });
			text = '';
		};
		while (!r.end()) {
			if (r.c === '{') {
				flush();
				pieces(r.balanced('{', '}'), out);
				continue;
			}
			if (r.c !== '\\') {
				if (r.c === '\n' && /^\n[ \t]*\n/.test(r.s.slice(r.i, r.i + 40))) {
					flush();
					out.push({ type: 'break' });
				} else text += r.c;
				r.i++;
				continue;
			}
			const at = r.i;
			const name = r.command();
			if (name === 'item') {
				flush();
				r.optional();
				out.push({ type: 'item' });
			} else if (name === 'begin' || name === 'end') {
				const env = (r.group() || '').trim();
				if (/^(itemize|enumerate|description|cvitems|highlights|onecolentry|twocolentry)$/.test(env)) {
					flush();
					if (name === 'begin') r.optional();
					out.push({ type: name === 'begin' ? 'list' : 'endlist' });
				} else {
					r.i = at;
					command(r); // tabular and friends: skip their specs
					text += '\n';
				}
			} else if (SUBSECTION_CMD.test(name)) {
				flush();
				r.optional();
				out.push({ type: 'sub', text: line(r.group() || '') });
			} else if (WRAPPERS.has(name) && /^\s*\{/.test(r.s.slice(r.i, r.i + 4))) {
				flush();
				pieces(r.group(), out);
			} else if (INLINE.has(name) || name in SYMBOLS || name in DROP_ARGS || ESCAPED.includes(name) || !/^[a-zA-Z]/.test(name) || /^fa[A-Z]/.test(name)) {
				r.i = at;
				const before = r.i;
				command(r);
				text += r.s.slice(before, r.i);
			} else {
				// An unknown command: with two or more arguments it's an entry, with one a list item.
				const args = r.groups();
				if (args.length >= 2) {
					flush();
					out.push({ type: 'entry', name, args });
				} else if (args.length === 1) {
					flush();
					out.push({ type: 'item' });
					pieces(args[0], out);
					out.push({ type: 'enditem' });
				}
			}
		}
		flush();
		return out;
	}

	function entryFromArgs(name, args, kind) {
		const e = { bullets: [], extra: [] };
		const rest = [];
		for (const raw of args) {
			if (/\\item\b/.test(raw)) {
				for (const it of raw.split(/\\item\b/).slice(1)) {
					const b = line(it.replace(/\\end\s*\{[^}]*\}/g, ''));
					if (b) e.bullets.push(b);
				}
				continue;
			}
			const t = line(raw).replace(/^[|,·•–-]\s*|\s*[|,·•–-]$/g, '');
			if (!t) continue;
			if (!e.date && isDate(t)) e.date = t;
			else if (!e.location && isPlace(t)) e.location = t;
			else rest.push(t);
		}
		if (kind === 'education') {
			const i = rest.findIndex(isDegree);
			if (i >= 0) e.degree = rest.splice(i, 1)[0];
			e.org = rest.shift() || '';
		} else {
			e.title = rest.shift() || '';
			e.org = rest.shift() || '';
		}
		for (const t of rest) {
			if (/\bgpa\b|\bgrade\b/i.test(t) && !e.gpa) e.gpa = t.replace(/^\s*(gpa|grade)\s*:?\s*/i, '');
			else if (t.length < 60 && !e.subtitle) e.subtitle = t;
			else e.description = e.description ? e.description + '\n\n' + t : t;
		}
		return e;
	}

	/* Put a heading line of a hand-made entry in the first free slot: the degree for education; for
	   jobs a **bold** line is the organization (the usual "bold company, italic role" layout). */
	function fill(e, text, kind) {
		const bold = /^\*\*[^*]+\*\*$/.test(text);
		const plainText = unmark(text);
		const slots = kind === 'education' && isDegree(plainText) ? ['degree', 'org', 'title'] : bold && kind !== 'projects' ? ['org', 'title'] : ['title', 'org'];
		const slot = slots.find((k) => !e[k]);
		if (slot) e[slot] = plainText;
		else e.subtitle = e.subtitle ? e.subtitle + ' ' + plainText : plainText;
	}

	/* A text line "Company <\hfill> Dates" (a hand-made CV): start or fill an entry from it. */
	function lineToEntry(left, right, current, kind) {
		const fresh = !current || current.loose || current.bullets.length || current.description || (current.date && current.location) || (current.date && isDate(right));
		const e = fresh ? { bullets: [], extra: [] } : current;
		const slot = isDate(right) ? 'date' : 'location';
		if (!e[slot]) e[slot] = right;
		if (left) fill(e, left, kind);
		return e;
	}

	function genericSection(title, src, notes) {
		let kind = V.kindFromTitle(title);
		const list = pieces(src);
		const entries = [];
		const lines = []; // plain text lines, for text and label/value sections
		let entry = null;
		let item = null; // text of the list item being read
		const pairsKind = () => kind === 'skills' || kind === 'languages';
		const endItem = () => {
			if (item === null) return;
			const parts = convert(item)
				.split('\n')
				.map((t) => t.replace(/\s+/g, ' ').trim())
				.filter(Boolean);
			const bullets = pairsKind() || parts.every((t) => /^\**[^:*]{1,40}\**\s*:\s*\S/.test(t)) ? parts : parts.length ? [parts.join(' ')] : [];
			for (const t of bullets) {
				lines.push(t);
				if (!entry) entries.push((entry = { bullets: [], extra: [] }));
				entry.bullets.push(t);
			}
			item = null;
		};
		for (const p of list) {
			if (p.type === 'item') {
				endItem();
				item = '';
			} else if (p.type === 'enditem' || p.type === 'endlist') endItem();
			else if (p.type === 'break') {
				endItem();
				if (entry && entry.loose && entry.description) entry.description += '\n\n';
			}
			else if (p.type === 'list') endItem();
			else if (p.type === 'sub') {
				endItem();
				entries.push((entry = { bullets: [], extra: [], title: p.text }));
			} else if (p.type === 'entry') {
				endItem();
				entries.push((entry = entryFromArgs(p.name, p.args, kind)));
				lines.push(...p.args.map(line).filter(Boolean));
				if (kind === 'skills' || kind === 'languages') {
					entry.pair = { label: line(p.args[0]), value: p.args.slice(1).map(line).filter(Boolean).join(', ') };
				}
			} else if (p.type === 'text') {
				if (item !== null) {
					item += p.tex;
					continue;
				}
				// Lines of loose text; "left <hfill/&> right" lines look like entry headings.
				for (const raw of convert(p.tex).split('\n')) {
					const cols = raw.split('\t').map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
					if (!cols.length) continue;
					lines.push(cols.join(' '));
					if (cols.length >= 2 && kind !== 'skills' && kind !== 'languages' && (isDate(cols[cols.length - 1]) || isPlace(cols[cols.length - 1]))) {
						const e = lineToEntry(cols.slice(0, -1).join(' '), cols[cols.length - 1], entry, kind);
						if (e !== entry) entries.push((entry = e));
					} else if (entry && !entry.loose && !entry.bullets.length && !entry.description && cols.join(' ').length < 90 && kind !== 'profile') {
						fill(entry, cols.join(' '), kind);
					} else if (entry) entry.description = (entry.description ? entry.description + (entry.description.endsWith('\n') ? '' : ' ') : '') + cols.join(' ');
					else entries.push((entry = { bullets: [], extra: [], description: cols.join(' '), loose: true }));
				}
			}
		}
		endItem();

		// Label/value lines ("Languages: Go, Python") make a skills list when the title doesn't say otherwise.
		const labelled = lines.filter((l) => /^\**[^:*]{1,40}\**\s*:\s*\S/.test(l));
		if (!kind && lines.length && labelled.length === lines.length && !list.some((p) => p.type === 'entry')) kind = 'skills';
		if (!kind) kind = entries.every((e) => e.loose) ? 'profile' : 'flexible';
		const type = V.KINDS[kind].type;

		const sec = { kind, title };
		if (type === 'text') {
			sec.text = entries
				.map((e) => [e.title, e.org, e.description, ...e.bullets].filter(Boolean).join(' '))
				.filter(Boolean)
				.join('\n\n')
				.replace(/[ \t]*\n\n[ \t]*/g, '\n\n')
				.trim();
		} else if (type === 'pairs') {
			const pairs = entries.filter((e) => e.pair).map((e) => e.pair);
			const fromLines = entries.filter((e) => !e.pair).flatMap((e) => [...e.bullets, ...(e.description ? e.description.split(/\s*[;\n]\s*/) : [])]);
			for (const l of fromLines.length ? fromLines : []) {
				for (const part of l.split(/\s{2,}|\s\|\s/)) {
					const m = /^\**([^:*]{1,40}?)\**\s*:\s*(.+)$/.exec(part.trim());
					// "English (Native)" or "English – Native" in a languages list
					const lang = kind === 'languages' && /^(.+?)\s*(?:\(([^)]+)\)|[–—-]\s+(.+))$/.exec(part.trim());
					if (m) pairs.push({ label: m[1].trim(), value: m[2].trim() });
					else if (lang) pairs.push({ label: lang[1], value: lang[2] || lang[3] });
					else if (part.trim()) pairs.push({ label: '', value: part.trim() });
				}
			}
			sec.items = pairs;
		} else {
			sec.items = entries.map((e) => {
				const { pair, loose, ...rest } = e;
				if (rest.description) rest.description = rest.description.replace(/[ \t]*\n\n[ \t]*/g, '\n\n').trim();
				return rest;
			});
		}
		return sec;
	}

	function genericHeader(source, head) {
		const cv = { name: '', headline: '', contact: [] };
		const one = (name, n = 1) => {
			const f = find(source, name, n);
			return f ? f.args.map(line).filter(Boolean).join(' ') : '';
		};
		// Commands of the common CV classes.
		cv.name = one('name', 2) || [one('firstname'), one('familyname') || one('lastname')].filter(Boolean).join(' ') || one('author');
		cv.headline = one('position') || one('tagline') || one('title') || one('headline');
		for (const [cmd, f] of [
			['email', (v) => v],
			['phone', (v) => v],
			['mobile', (v) => v],
			['address', (v) => v],
			['location', (v) => v],
			['homepage', (v) => v],
			['website', (v) => v],
			['github', (v) => (v.includes('.') ? v : 'github.com/' + v)],
			['linkedin', (v) => (v.includes('.') ? v : 'linkedin.com/in/' + v)],
		]) {
			const f2 = find(source, cmd, cmd === 'address' ? 3 : 1);
			const v = f2 ? f2.args.map(line).filter(Boolean).join(', ') : '';
			if (v) cv.contact.push(f(v));
		}
		const social = /\\social\s*\[(\w+)\]\s*\{([^}]*)\}/g;
		let m;
		while ((m = social.exec(source))) cv.contact.push({ github: 'github.com/', linkedin: 'linkedin.com/in/', twitter: 'x.com/' }[m[1]] ? { github: 'github.com/', linkedin: 'linkedin.com/in/', twitter: 'x.com/' }[m[1]] + m[2] : m[2]);

		// The heading block of an article-style CV: name first, then contact details.
		const text = convert(head.replace(/\\(maketitle|makecvtitle|makecvheader|makecvfooter)\b/g, ''));
		const parts = text
			.split(/\n|\t|\s\|\s|\s[|·•⋄◇]\s|\s{3,}/)
			.map((t) => unmark(t.replace(/\s+/g, ' ')).replace(/^[|·•,–-]\s*|\s*[|·•,–-]$/g, ''))
			.filter(Boolean);
		if (!cv.name && parts.length) cv.name = parts.shift();
		else if (parts[0] && parts[0] === cv.name) parts.shift();
		const contactLike = (t) => t.includes('@') || /\d[\d\s().+-]{6,}\d/.test(t) || V.DOMAIN.test(t) || /^\[.*\]\(.*\)$/.test(t) || isPlace(t);
		for (const t of parts) {
			if (cv.contact.includes(t)) continue;
			if (!cv.headline && !contactLike(t) && t.length < 80 && !cv.contact.length) cv.headline = t;
			else cv.contact.push(t);
		}
		cv.name = unmark(cv.name);
		cv.contact = cv.contact.map((c) => c.replace(/^\[([^\]]+)\]\((mailto:|tel:)[^)]*\)$/, '$1'));
		return cv;
	}

	function parseGeneric(source, body, notes) {
		const { head, sections } = splitSections(body);
		const cv = genericHeader(source, head);
		cv.sections = sections.map((s) => genericSection(s.title, s.body, notes));
		if (/\\(input|include)\s*\{/.test(body))
			notes.add('This CV is split over several files with \\input or \\include, and only this one was read. Paste the content of the other files in its place, then import again.');
		if (!sections.length) notes.add('No \\section commands were found, so only the name and contact details could be read.');
		return cv;
	}

	/* ---------- entry point ---------- */

	V.fromLatex = function (source) {
		source = String(source || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
		if (!source.trim()) throw new Error('There is nothing to import. Choose a .tex file or paste LaTeX code.');
		if (source.startsWith('PK\u0003\u0004'))
			throw new Error('This is a .zip, which is how Overleaf downloads whole projects. Open the .tex file inside it, or copy the code from Overleaf’s editor and paste it here.');
		if (source.startsWith('%PDF')) throw new Error('This is a PDF. Vitae imports the LaTeX source instead: the .tex file, or the code copied from Overleaf’s editor.');
		if (!/\\[a-zA-Z]/.test(source)) throw new Error('This doesn’t look like LaTeX: it has no commands such as \\section or \\begin.');

		const notes = noteBook();
		const clean = stripComments(source);
		const settings = readSettings(clean);
		const { body } = documentBody(clean);
		const vitae = /\\begin\s*\{cvsection\}|\\cvname\s*\{/.test(body);
		const raw = vitae ? parseVitae(body, notes) : parseGeneric(clean, body, notes);
		if (!vitae) notes.add('This file wasn’t written by Vitae, so its layout was read as well as possible. Check each section, and pick a design in the Design tab.');

		const cv = V.normalize({ version: 3, ...raw, settings: settings || undefined });
		if (!cv.name.trim() && !cv.sections.length && !cv.contact.length) throw new Error('No CV content was found in this LaTeX: no name, contact details or sections.');
		if (!cv.contact.length) cv.contact = [''];
		return { cv, vitae, hasSettings: Boolean(settings), notes: notes.list() };
	};
})();
