/* Turns a CV object into the HTML shown in the preview and printed to PDF. */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
	const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
	V.esc = esc;

	const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
	const DOMAIN = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i;
	const PHONE = /^\+?[\d\s().-]{7,}$/;
	const t = (s) => (s || '').trim();

	/* Where a link written by the user should point, or null if it isn't safe or recognisable. */
	function linkHref(u) {
		u = u.trim();
		if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
		if (EMAIL.test(u)) return 'mailto:' + u;
		if (DOMAIN.test(u)) return 'https://' + u;
		return null;
	}

	function emphasis(s) {
		return esc(s)
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
			.replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
	}

	/* Minimal inline markup: **bold**, *italic*, [text](url). */
	function inline(raw) {
		const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
		let out = '';
		let last = 0;
		let m;
		while ((m = re.exec(raw))) {
			out += emphasis(raw.slice(last, m.index));
			const href = linkHref(m[2]);
			out += href ? `<a href="${esc(href)}">${emphasis(m[1])}</a>` : emphasis(m[0]);
			last = re.lastIndex;
		}
		return out + emphasis(raw.slice(last));
	}
	V.inline = inline;

	const paragraphs = (text) =>
		text
			.split(/\n\s*\n/)
			.map(t)
			.filter(Boolean)
			.map((p) => `<p>${inline(p)}</p>`)
			.join('');

	const bareUrl = (u) => u.replace(/^https?:\/\//i, '').replace(/\/$/, '');

	/* Shared with the LaTeX export so links are detected the same way in both. */
	Object.assign(V, { EMAIL, DOMAIN, PHONE, linkHref, bareUrl });

	/* Contact lines link themselves when they look like an email, phone or web address. */
	function contactItem(text) {
		if (/^\[[^\]]+\]\([^)]+\)$/.test(text)) return inline(text);
		if (EMAIL.test(text)) return `<a href="mailto:${esc(text)}">${esc(text)}</a>`;
		if (DOMAIN.test(text)) return `<a href="${esc(linkHref(text))}">${esc(bareUrl(text))}</a>`;
		if (PHONE.test(text) && /\d{3}/.test(text)) return `<a href="tel:${esc(text.replace(/[^\d+]/g, ''))}">${esc(text)}</a>`;
		return emphasis(text);
	}

	/* ---------- entries ---------- */

	function linkHtml(u) {
		u = t(u);
		if (!u) return '';
		const href = linkHref(u);
		return href ? ` <a class="e-link" href="${esc(href)}">${esc(bareUrl(u))}</a>` : ` <span class="e-link">${esc(u)}</span>`;
	}

	/* Title line pieces shared by every layout. */
	function titleBits(e) {
		const status = t(e.status) ? `(${t(e.status).toLowerCase()})` : '';
		const sub = [t(e.subtitle), status].filter(Boolean).join(' ');
		return { title: inline(V.entryTitle(e)), sub: sub ? ` <span class="sub">${inline(sub)}</span>` : '', link: linkHtml(e.link) };
	}

	const when = (s) => (t(s) ? `<span class="when">${esc(t(s))}</span>` : '');
	const row = (left, right) => `<div class="row">${left}${right}</div>`;

	function details(e) {
		let h = t(e.description) ? paragraphs(e.description) : '';
		const lines = [];
		if (t(e.gpa)) lines.push(['GPA', e.gpa]);
		if (t(e.coursework)) lines.push(['Relevant coursework', e.coursework]);
		for (const x of e.extra) if (t(x.label) || t(x.value)) lines.push([x.label, x.value]);
		h += lines.map(([l, v]) => `<p class="detail">${t(l) ? `<strong>${inline(t(l))}:</strong> ` : ''}${inline(t(v))}</p>`).join('');
		const bullets = e.bullets.map(t).filter(Boolean);
		if (bullets.length) h += `<ul class="points">${bullets.map((b) => `<li>${inline(b)}</li>`).join('')}</ul>`;
		return h;
	}

	const ENTRY_LAYOUTS = {
		/* Title and dates, then organization and location. */
		standard(e) {
			const b = titleBits(e);
			let h = '';
			if (b.title || b.sub || b.link || t(e.date)) h += row(`<h3>${b.title}${b.sub}${b.link}</h3>`, when(e.date));
			if (t(e.org) || t(e.location)) h += row(`<span class="place">${inline(t(e.org))}</span>`, when(e.location));
			return h + details(e);
		},
		/* Organization and location, then the role in italics with dates. */
		'org-first'(e) {
			if (!t(e.org)) return ENTRY_LAYOUTS.standard(e);
			const b = titleBits(e);
			let h = row(`<h3 class="org">${inline(t(e.org))}</h3>`, when(e.location));
			if (b.title || b.sub || b.link || t(e.date)) h += row(`<span class="role">${b.title}${b.sub}${b.link}</span>`, when(e.date));
			return h + details(e);
		},
		/* Everything on one line, dates on the right. */
		compact(e) {
			const b = titleBits(e);
			const rest = [t(e.org), t(e.location)].filter(Boolean).map(inline).join(', ');
			const place = rest ? `<span class="place">${b.title ? ', ' : ''}${rest}</span>` : '';
			return row(`<div class="line"><h3>${b.title}</h3>${b.sub}${place}${b.link}</div>`, when(e.date)) + details(e);
		},
		/* Dates and location in a narrow left column. */
		timeline(e) {
			const b = titleBits(e);
			const side = `<div class="tl-side">${esc(t(e.date))}${t(e.location) ? `<span>${esc(t(e.location))}</span>` : ''}</div>`;
			let main = b.title || b.sub || b.link ? `<h3>${b.title}${b.sub}${b.link}</h3>` : '';
			if (t(e.org)) main += `<div class="place">${inline(t(e.org))}</div>`;
			return `<div class="tl">${side}<div class="tl-main">${main}${details(e)}</div></div>`;
		},
	};

	const entry = (e, layout) => `<div class="entry">${(ENTRY_LAYOUTS[layout] || ENTRY_LAYOUTS.standard)(e)}</div>`;

	/* ---------- label / value lists ---------- */

	function pairs(items, layout) {
		const rows = items.filter((p) => !V.isBlank(p));
		if (layout === 'inline') {
			return `<div class="pairs-inline">${rows.map((p) => `<p>${t(p.label) ? `<strong>${inline(t(p.label))}:</strong> ` : ''}${inline(t(p.value))}</p>`).join('')}</div>`;
		}
		const cls = layout === 'stacked' ? 'pairs stacked' : 'pairs';
		return `<dl class="${cls}">${rows.map((p) => `<dt>${inline(t(p.label))}</dt><dd>${inline(t(p.value))}</dd>`).join('')}</dl>`;
	}

	/* ---------- sections ---------- */

	/* The heading is wrapped with the first block ("keep") so a page never ends on a lone heading. */
	function section(s, settings) {
		const heading = s.heading || settings.heading;
		const layout = s.layout || V.layoutFor(s.kind, settings.format);
		const head = t(s.title) ? `<h2>${inline(t(s.title))}</h2>` : '';
		const open = `<section data-kind="${esc(s.kind)}" data-heading="${esc(heading)}" data-layout="${esc(layout)}">`;
		if (s.type === 'text') return `${open}<div class="keep">${head}${paragraphs(s.text)}</div></section>`;
		if (s.type === 'pairs') return `${open}<div class="keep">${head}${pairs(s.items, layout)}</div></section>`;
		const [first, ...rest] = s.items.filter((e) => !V.isBlank(e)).map((e) => entry(e, layout));
		return `${open}<div class="keep">${head}${first}</div>${rest.join('')}</section>`;
	}

	V.renderCV = function (cv) {
		const contact = cv.contact.map(t).filter(Boolean);
		const sections = cv.sections.filter((s) => !V.isBlankSection(s));
		if (!t(cv.name) && !t(cv.headline) && !contact.length && !sections.length) {
			return '<p class="cv-empty">Fill in the form and your CV appears here, laid out as it will print.</p>';
		}
		let h = '<header><div class="ident">';
		if (t(cv.name)) h += `<h1>${esc(t(cv.name))}</h1>`;
		if (t(cv.headline)) h += `<p class="headline">${inline(t(cv.headline))}</p>`;
		h += '</div>';
		if (contact.length) h += `<ul class="contact">${contact.map((c) => `<li>${contactItem(c)}</li>`).join('')}</ul>`;
		h += '</header>';
		return h + sections.map((s) => section(s, cv.settings)).join('');
	};
})();
