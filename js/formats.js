/* Professional formats and the other Design options.
   To add a format: create css/formats/<id>.css (scope every rule with .cv[data-format="<id>"])
   and add an entry below. The first entry is the default for new CVs. Its defaults are applied when the
   format is picked; `layouts` sets the content layout of sections left on "Default" (by section kind
   or type, falling back to the kind's own layout in kinds.js). `latex` holds the same look for the
   LaTeX export, as overrides of LATEX_BASE in latex.js. */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	V.FORMATS = [
		{
			id: 'harvard',
			name: 'Harvard',
			description: 'The classic Harvard résumé: Times, centered headings in capitals, organization before role.',
			defaults: { font: 'times', heading: 'center', accent: '#000000', fontSize: 11 },
			margins: { v: 14, h: 16 },
			layouts: { entries: 'org-first', pairs: 'inline', projects: 'standard', certifications: 'compact', publications: 'standard' },
			latex: { align: 'center', name: 1.55, nameMargin: 0.15, headline: 1, headlineMargin: 0.2, headlineMuted: false, listTop: 0.2, listGap: 0.1, listIndent: 1.25, contactSep: 'bullet', headingSize: 1, headingCase: 'upper', orgCaps: true, educationUpright: true, lineHeight: 1.3, secGap: 1.1, entryGap: 0.75, colors: { ink: '000000', muted: '000000', rule: '000000' } },
		},
		{
			id: 'sidebar',
			name: 'Sidebar',
			description: 'Section headings in a left column. Calm and easy to scan.',
			defaults: { font: 'plex-sans', heading: 'side', accent: '#17624a', fontSize: 10 },
			latex: {},
		},
		{
			id: 'classic',
			name: 'Classic',
			description: 'Centered name, serif type and ruled headings. Safe for any field.',
			defaults: { font: 'source-serif', heading: 'above', accent: '#1f2a44', fontSize: 10.5 },
			latex: { align: 'center', name: 2.3, headingSize: 1.1, headingCase: 'smallcaps', lineHeight: 1.4, secGap: 1.15 },
		},
		{
			id: 'modern',
			name: 'Modern',
			description: 'A large name under an accent bar, with shaded headings.',
			defaults: { font: 'source-sans', heading: 'band', accent: '#2457a6', fontSize: 10.5 },
			latex: { accentBar: true, name: 2.6, headlineAccent: true, headingSize: 1, secGap: 1.2 },
		},
		{
			id: 'compact',
			name: 'Compact',
			description: 'Tight spacing and slim margins to fit more on one page.',
			defaults: { font: 'lato', heading: 'below', accent: '#0f5e73', fontSize: 9.5 },
			margins: { v: 10, h: 12 },
			latex: { align: 'split', name: 1.9, nameMargin: 0, headlineTop: 0.15, headlineMargin: 0, listTop: 0.2, listGap: 0.05, lineHeight: 1.35, secGap: 0.75, entryGap: 0.55, gutter: 8 },
		},
		{
			id: 'executive',
			name: 'Executive',
			description: 'Garamond, small capitals and centered headings. Formal.',
			defaults: { font: 'eb-garamond', heading: 'centered', accent: '#6b1f2a', fontSize: 11 },
			latex: { align: 'center', name: 2.4, nameBold: false, nameSmallCaps: true, headlineItalic: true, headingSize: 1.1, headingCase: 'smallcaps', headingBold: false, secGap: 1.2 },
		},
	];

	V.DEFAULT_MARGINS = { v: 12, h: 14 }; // mm
	V.format = (id) => V.FORMATS.find((f) => f.id === id) || V.FORMATS[0];

	/* The layout a section on "Default" gets under a format. */
	V.layoutFor = (kindId, formatId) => {
		const k = V.kind(kindId);
		const l = V.format(formatId).layouts || {};
		return l[kindId] || l[k.type] || k.layout || '';
	};

	/* Section heading styles: the CSS for each lives in css/headings.css. */
	V.HEADINGS = [
		['side', 'Side column'],
		['above', 'Above the line'],
		['below', 'Below the line'],
		['band', 'Shaded band'],
		['center', 'Centered'],
		['centered', 'Between lines'],
		['plain', 'No line'],
	];
	V.headingName = (id) => (V.HEADINGS.find((h) => h[0] === id) || V.HEADINGS[0])[1];

	V.FONT_SIZES = [9, 9.5, 10, 10.5, 11, 12];
	V.PAGE_LIMITS = [
		[1, '1 page'],
		[2, '2 pages'],
		[3, '3 pages'],
		[0, 'No limit'],
	];
	V.PAPERS = {
		letter: { w: 215.9, h: 279.4, css: 'letter', name: 'US Letter' },
		a4: { w: 210, h: 297, css: 'A4', name: 'A4' },
	};
	V.ACCENTS = [
		['#000000', 'Black'],
		['#17624a', 'Green'],
		['#0f5e73', 'Teal'],
		['#2457a6', 'Blue'],
		['#1f2a44', 'Navy'],
		['#5b3a8c', 'Violet'],
		['#6b1f2a', 'Burgundy'],
		['#3d434d', 'Graphite'],
	];

	/* Load every format's stylesheet; `onload` lets the preview re-measure once styles arrive. */
	V.loadFormatStyles = function (onload) {
		for (const f of V.FORMATS) {
			const link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = `css/formats/${f.id}.css`;
			link.addEventListener('load', onload);
			document.head.appendChild(link);
		}
	};
})();
