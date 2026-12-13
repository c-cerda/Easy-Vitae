/* Data model, defaults and browser draft storage. Needs kinds.js and formats.js loaded first. */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	const STORAGE_KEY = 'vitae.cv.v1';

	const uid = () => Math.random().toString(36).slice(2, 10);
	const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
	const arr = (v) => (Array.isArray(v) ? v : []);
	const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

	const ENTRY_TEXT = ['title', 'subtitle', 'org', 'location', 'date', 'link', 'degree', 'field', 'status', 'gpa', 'coursework', 'description'];

	/* Blank items, keyed by the editor's "add" kinds. */
	V.make = function (what) {
		switch (what) {
			case 'contact':
				return '';
			case 'entry':
				return normEntry({});
			case 'pair':
			case 'extra':
				return { id: uid(), label: '', value: '' };
		}
		throw new Error('Unknown item: ' + what);
	};

	V.makeSection = function (kindId) {
		const k = V.kind(kindId);
		const s = { id: uid(), kind: kindId, type: k.type, title: k.title, heading: '', layout: '' };
		if (k.type === 'text') s.text = '';
		else s.items = [V.make(k.type === 'pairs' ? 'pair' : 'entry')];
		return s;
	};

	function normEntry(e) {
		e = e || {};
		const out = { id: str(e.id) || uid() };
		for (const k of ENTRY_TEXT) out[k] = str(e[k]);
		out.bullets = arr(e.bullets).map(str);
		out.extra = arr(e.extra).map((x) => ({ id: str(x && x.id) || uid(), label: str(x && x.label), value: str(x && x.value) }));
		return out;
	}

	/* Drafts from before section types existed: guess the kind from shape and title. */
	function guessKind(s) {
		const title = str(s.title).toLowerCase();
		if (s.type === 'text') return /interest|hobb/.test(title) ? 'interests' : 'profile';
		if (s.type === 'pairs') return /language|idioma/.test(title) ? 'languages' : 'skills';
		if (/educ/.test(title)) return 'education';
		if (/experience|work|employ/.test(title)) return 'experience';
		if (/project/.test(title)) return 'projects';
		return 'flexible';
	}

	function normSection(s, version) {
		const kind = V.KINDS[s.kind] ? s.kind : guessKind(s);
		const k = V.KINDS[kind];
		const layouts = V.LAYOUTS[k.type].map((l) => l[0]);
		const base = {
			id: str(s.id) || uid(),
			kind,
			type: k.type,
			title: str(s.title),
			heading: pick(s.heading, V.HEADINGS.map((h) => h[0]), ''),
			// '' follows the format. Before v3 every section stored a layout; the kind's default meant "not chosen".
			layout: version < 3 && s.layout === k.layout ? '' : pick(s.layout, layouts, ''),
		};
		if (k.type === 'text') return { ...base, text: str(s.text) };
		if (k.type === 'pairs')
			return { ...base, items: arr(s.items).map((p) => ({ id: str(p && p.id) || uid(), label: str(p && p.label), value: str(p && p.value) })) };
		return { ...base, items: arr(s.items).map(normEntry) };
	}

	function normSettings(raw) {
		raw = raw || {};
		const format = V.format(raw.format);
		const d = format.defaults;
		const accent = /^#[0-9a-f]{6}$/i.test(raw.accent) ? raw.accent.toLowerCase() : d.accent;
		return {
			format: format.id,
			font: V.FONTS.some((f) => f.id === raw.font) ? raw.font : d.font,
			fontSize: pick(Number(raw.fontSize), V.FONT_SIZES, d.fontSize),
			heading: pick(raw.heading, V.HEADINGS.map((h) => h[0]), d.heading),
			pageLimit: pick(Number(raw.pageLimit), V.PAGE_LIMITS.map((p) => p[0]), 2),
			paper: raw.paper === 'a4' ? 'a4' : 'letter',
			accent,
		};
	}

	/* Coerce anything (stored draft, future imports) into a valid CV object. */
	V.normalize = function (raw) {
		raw = raw && typeof raw === 'object' ? raw : {};
		const version = Number(raw.version) || 1;
		return {
			version: 3,
			name: str(raw.name),
			headline: str(raw.headline),
			contact: arr(raw.contact).map(str),
			sections: arr(raw.sections)
				.filter((s) => s && (V.KINDS[s.kind] || V.LAYOUTS[s.type]))
				.map((s) => normSection(s, version)),
			settings: normSettings(raw.settings),
		};
	};

	V.emptyCV = function () {
		return V.normalize({
			version: 3,
			contact: [''],
			sections: ['profile', 'experience', 'education', 'projects', 'skills'].map(V.makeSection),
		});
	};

	V.sampleCV = function () {
		const sec = (kind, props) => ({ ...V.makeSection(kind), ...props });
		return V.normalize({
			version: 3,
			name: 'Alex Morgan',
			headline: 'Backend Software Engineer',
			contact: ['alex.morgan@example.com', '+1 555 010 2030', 'Austin, TX', 'github.com/alexmorgan'],
			sections: [
				sec('profile', {
					text: 'Backend engineer with four years of experience building payment and logistics services in Go and Python. I care about systems that are boring to operate: clear interfaces, good observability and predictable deploys.',
				}),
				sec('experience', {
					items: [
						{
							title: 'Software Engineer II',
							org: 'Freightline Logistics',
							location: 'Austin, TX',
							date: 'Mar 2023 – Present',
							bullets: [
								'Led the rewrite of the shipment-tracking service in Go, cutting p95 latency from 820 ms to 140 ms.',
								'Designed an event pipeline on Kafka that replaced nightly batch jobs with near real-time updates.',
								'Mentored three junior engineers and ran the team’s on-call rotation.',
							],
						},
						{
							title: 'Software Engineer',
							org: 'Paywell',
							location: 'Remote',
							date: 'Jun 2021 – Feb 2023',
							bullets: [
								'Built reconciliation services for card payments processing **$40M** per month.',
								'Added tracing with OpenTelemetry across 12 services, halving the time to diagnose incidents.',
							],
						},
					],
				}),
				sec('education', {
					items: [
						{
							degree: 'Bachelor of Science',
							field: 'Computer Science',
							org: 'University of Texas at Austin',
							location: 'Austin, TX',
							date: '2017 – 2021',
							gpa: '3.7 / 4.0',
							coursework: 'Distributed Systems, Databases, Operating Systems, Computer Networks.',
						},
					],
				}),
				sec('projects', {
					items: [
						{
							title: 'tinyqueue',
							subtitle: '(open source)',
							link: 'github.com/alexmorgan/tinyqueue',
							date: '2022',
							bullets: ['A durable job queue backed by SQLite, used in production by a handful of small teams.'],
						},
					],
				}),
				sec('certifications', {
					items: [{ title: 'AWS Certified Developer – Associate', org: 'Amazon Web Services', date: '2024' }],
				}),
				sec('skills', {
					items: [
						{ label: 'Languages', value: 'Go, Python, SQL, TypeScript' },
						{ label: 'Infrastructure', value: 'PostgreSQL, Kafka, Redis, Docker, Kubernetes, AWS' },
					],
				}),
				sec('languages', {
					items: [
						{ label: 'English', value: 'Native' },
						{ label: 'Spanish', value: 'Professional' },
					],
				}),
			],
		});
	};

	/* Keys that describe structure or presentation rather than content. */
	const META = new Set(['id', 'type', 'kind', 'heading', 'layout']);

	/* True when a value holds nothing the reader would see. */
	V.isBlank = function isBlank(v) {
		if (typeof v === 'string') return v.trim() === '';
		if (Array.isArray(v)) return v.every(isBlank);
		if (v && typeof v === 'object') return Object.entries(v).every(([k, x]) => META.has(k) || isBlank(x));
		return true;
	};

	/* A section counts as empty when its body is, whatever its title. */
	V.isBlankSection = (s) => V.isBlank(s.type === 'text' ? s.text : s.items);

	/* Whether the CV holds anything the user wrote (default section titles alone don't count). */
	V.hasContent = (cv) => !V.isBlank([cv.name, cv.headline, cv.contact]) || cv.sections.some((s) => !V.isBlankSection(s));

	/* Text that names an entry: its title, or degree + field for education. */
	V.entryTitle = (e) => e.title.trim() || [e.degree.trim(), e.field.trim()].filter(Boolean).join(' in ');

	V.loadDraft = function () {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			return raw ? V.normalize(JSON.parse(raw)) : null;
		} catch (e) {
			return null;
		}
	};

	V.saveDraft = function (cv) {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(cv));
			return true;
		} catch (e) {
			return false;
		}
	};
})();
