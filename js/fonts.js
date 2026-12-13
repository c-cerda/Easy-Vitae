/* Fonts offered in Design. To add one: append an entry; `google` is its Google Fonts css2 family spec
   (check it loads, because one bad spec breaks the whole request). `latex` is the preamble line that loads
   the same font for the LaTeX export (it must work with pdfLaTeX). */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	V.FONTS = [
		{ id: 'times', name: 'Times New Roman', kind: 'serif', google: 'Tinos:ital,wght@0,400;0,700;1,400', latex: '\\usepackage{newtxtext}',
		  // Tinos has the same letter widths as Times New Roman; used where Times isn't installed.
		  stack: '"Times New Roman", Tinos, Times, serif' },
		{ id: 'plex-sans', name: 'IBM Plex Sans', kind: 'sans', google: 'IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage[sfdefault]{plex-sans}' },
		{ id: 'source-sans', name: 'Source Sans 3', kind: 'sans', google: 'Source+Sans+3:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage[default]{sourcesanspro}' },
		{ id: 'lato', name: 'Lato', kind: 'sans', google: 'Lato:ital,wght@0,400;0,700;1,400', latex: '\\usepackage[default]{lato}' },
		{ id: 'fira-sans', name: 'Fira Sans', kind: 'sans', google: 'Fira+Sans:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage[sfdefault]{FiraSans}' },
		{ id: 'roboto', name: 'Roboto', kind: 'sans', google: 'Roboto:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage[sfdefault]{roboto}' },
		{ id: 'source-serif', name: 'Source Serif 4', kind: 'serif', google: 'Source+Serif+4:ital,wght@0,400;0,600;1,400', latex: '\\usepackage{sourceserifpro}' },
		{ id: 'plex-serif', name: 'IBM Plex Serif', kind: 'serif', google: 'IBM+Plex+Serif:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage{plex-serif}' },
		{ id: 'eb-garamond', name: 'EB Garamond', kind: 'serif', google: 'EB+Garamond:ital,wght@0,400;0,500;0,600;1,400', latex: '\\usepackage{ebgaramond}' },
		{ id: 'merriweather', name: 'Merriweather', kind: 'serif', google: 'Merriweather:ital,wght@0,400;0,700;1,400', latex: '\\usepackage{merriweather}' },
	];

	const FALLBACK = {
		sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
		serif: 'Georgia, "Times New Roman", serif',
	};

	V.font = (id) => V.FONTS.find((f) => f.id === id) || V.FONTS[0];
	V.fontStack = (id) => {
		const f = V.font(id);
		return f.stack || `"${f.name}", ${FALLBACK[f.kind]}`;
	};

	/* One stylesheet request for every family; browsers only download the faces a page actually uses. */
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = 'https://fonts.googleapis.com/css2?' + V.FONTS.map((f) => 'family=' + f.google).join('&') + '&display=swap';
	document.head.appendChild(link);
})();
