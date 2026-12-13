/* LaTeX export. Produces one self-contained .tex file that compiles with pdfLaTeX (also XeLaTeX
   and LuaLaTeX) and reproduces the chosen design.

   The document body uses one command per editor field, so the file stays readable by hand and can
   be read back into Vitae:
     \cvname{..}  \cvheadline{..}  \cvcontact{..}  \makecvheader
     \begin{cvsection}[kind=.., heading=.., layout=..]{Title}
       \cvtext{..}                                        paragraph sections
       \begin{cvlist} \cvpair{label}{value} \end{cvlist}  label/value sections
       \begin{cventry} \entrytitle{..} \entryitem{..} \end{cventry}
     \end{cvsection}
   The preamble defines those commands; the "look" block in it comes from the format's `latex`
   settings in formats.js. */
(function () {
	const V = (window.Vitae = window.Vitae || {});
	const L = String.raw;

	/* Look shared by all formats; each format's `latex` object overrides parts of it. */
	V.LATEX_BASE = {
		// Spacing mirrors cv.css and the format CSS (values in em, as there), so pages break alike.
		align: 'left', // left | center | split (name left, contact lines right)
		accentBar: false,
		name: 2.1, // sizes are multiples of the text size, like em in the CSS
		nameBold: true,
		nameSmallCaps: false,
		nameMargin: 0.3, // h1 margin-bottom, in name em
		headline: 1.1,
		headlineTop: 0, // headline margin-top, in headline em
		headlineMargin: 0.45, // headline margin-bottom, in headline em
		headlineMuted: true,
		headlineAccent: false,
		headlineItalic: false,
		contactSep: 'space', // space | bullet | line
		headingSize: 0.95,
		headingBold: true,
		headingCase: 'none', // none | upper | smallcaps
		orgCaps: false,
		educationUpright: false,
		lineHeight: 1.45,
		secGap: 1,
		entryGap: 0.95,
		gutter: 9.5,
		listTop: 0.35, // .points margin-top
		listGap: 0.15, // li + li margin-top
		listIndent: 1.1,
		colors: { ink: '1C2230', muted: '5B6472', rule: 'D8DCE2' },
	};

	/* How the browser sizes a line: a box line-height tall, with the font's ascent and descent
	   (about 0.88em and 0.22em for these fonts) centered in it. TeX measures from baseline to baseline
	   instead, so at a page top, under a rule or a shaded band, and at the page bottom the engine adds
	   what the browser's box has there. */
	const ASCENT = 0.88;
	const DESCENT = 0.22;
	const below = (lh) => (lh - ASCENT - DESCENT) / 2 + DESCENT; // em under the baseline
	const above = (lh) => lh - below(lh); // em over the baseline

	/* ---------- text conversion ---------- */

	const ESC = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#', '^': '\\textasciicircum{}', _: '\\_', '%': '\\%', '~': '\\textasciitilde{}' };
	// Characters pdfLaTeX's UTF-8 support doesn't cover on its own.
	const UNICODE = { '→': '\\textrightarrow{}', '←': '\\textleftarrow{}', '↔': '$\\leftrightarrow$', '≈': '$\\approx$', '≤': '$\\leq$', '≥': '$\\geq$', '×': '$\\times$', '✓': '$\\checkmark$', '★': '$\\star$', '…': '\\ldots{}' };

	const tex = (s) =>
		String(s == null ? '' : s)
			.replace(/\s*\n\s*/g, ' ')
			.replace(/[\\{}$&#^_%~]/g, (c) => ESC[c])
			.replace(/[→←↔≈≤≥×✓★…]/g, (c) => UNICODE[c])
			// Keep what was typed: TeX would turn -- into a dash, '' into a quote and << into «.
			.replace(/`/g, '\\textasciigrave{}')
			.replace(/([-'<>])(?=\1)/g, '$1{}');

	/* A URL inside a command argument: only these characters need care. */
	const texUrl = (u) => u.replace(/[\\{}]/g, '').replace(/[%#&]/g, (c) => '\\' + c).replace(/~/g, '\\string~');

	const emphasis = (s) =>
		tex(s)
			.replace(/\*\*([^*]+)\*\*/g, '\\textbf{$1}')
			.replace(/\*([^*\s][^*]*)\*/g, '\\emph{$1}');

	/* Same inline markup as the preview: **bold**, *italic*, [text](url). */
	function inline(raw) {
		const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
		let out = '';
		let last = 0;
		let m;
		raw = raw.trim();
		while ((m = re.exec(raw))) {
			out += emphasis(raw.slice(last, m.index));
			const href = V.linkHref(m[2]);
			out += href ? `\\href{${texUrl(href)}}{${emphasis(m[1])}}` : emphasis(m[0]);
			last = re.lastIndex;
		}
		return out + emphasis(raw.slice(last));
	}

	/* Paragraph text: blank lines stay paragraph breaks. */
	const paragraphs = (text) =>
		text
			.split(/\n\s*\n/)
			.map((p) => p.trim())
			.filter(Boolean)
			.map(inline)
			.join('\n\n');

	function contact(text) {
		text = text.trim();
		if (/^\[[^\]]+\]\([^)]+\)$/.test(text)) return inline(text);
		if (V.EMAIL.test(text)) return `\\href{mailto:${texUrl(text)}}{${tex(text)}}`;
		if (V.DOMAIN.test(text)) return `\\href{${texUrl(V.linkHref(text))}}{${tex(V.bareUrl(text))}}`;
		if (V.PHONE.test(text) && /\d{3}/.test(text)) return `\\href{tel:${text.replace(/[^\d+]/g, '')}}{${tex(text)}}`;
		return inline(text);
	}

	/* ---------- preamble ---------- */

	const num = (n) => String(Math.round(n * 100) / 100);
	const size = (pt, lh) => `\\fontsize{${num(pt)}}{${num(pt * lh)}}\\selectfont`;
	const hex = (c) => c.replace('#', '').toUpperCase();

	/* The commands that draw the CV. Same for every format. */
	const ENGINE = L`\makeatletter
\pagestyle{empty}
\setlength\parindent{0pt}
\setlength\parskip{0pt}
\clubpenalty\@M \widowpenalty\@M % at least two lines of a paragraph on each page, as in the browser
\AtBeginDocument{\normalsize\color{cvink}\raggedright}

% Header: \cvname, \cvheadline and any number of \cvcontact, then \makecvheader.
\def\cv@name{}\def\cv@headline{}\def\cv@contacts{}
\newcommand\cvname[1]{\gdef\cv@name{#1}}
\newcommand\cvheadline[1]{\gdef\cv@headline{#1}}
\newcommand\cvcontact[1]{\ifx\cv@contacts\@empty\g@addto@macro\cv@contacts{#1}\else\g@addto@macro\cv@contacts{\cvcontactsep#1}\fi}

% Helpers.
\newcommand\cv@ifblank[3]{\if\relax\detokenize{#1}\relax#2\else#3\fi}
% A rule like a CSS border: \cv@hrule{space under the line above}{space under a line, for the line below}
\newcommand\cv@padline[1]{\ifdim\prevdepth>-1000\p@\ifdim\prevdepth<#1\vskip\dimexpr#1-\prevdepth\relax\fi\fi}
\newcommand\cv@hrule[2]{\cv@padline{#1}{\color{cvrule}\hrule height 0.75pt}\prevdepth=#2\relax}
\newcommand\cv@hstrut{\rule[-\cv@hdp]{0pt}{\dimexpr\cv@hb+\cv@hdp\relax}}
\newcommand\cv@midrule{{\color{cvrule}\leaders\hrule height 0.6ex depth -0.55ex\hfill}}
\newcommand\cv@title[1]{{\color{cvaccent}\cvheadingfont\cvheadingcase{#1}}}
\newcommand\cv@when[1]{{\color{cvmuted}#1}}
\newcommand\cv@gutsep{1.5em}
% A heading in the side column is placed at the start of the section's first line.
\def\cv@pending{}
\newcommand\cv@lead{\ifx\cv@pending\@empty\else\makebox[0pt][r]{\parbox[t]{\cvgutter}{\raggedright\cv@pending}\hspace{\cv@gutsep}}\global\let\cv@pending\@empty\fi}
% One line with text on the left and dates or place on the right.
\newlength\cv@rw
\newcommand\cv@row[2]{\par{\rightskip\z@\parfillskip\z@\noindent\cv@lead
  \settowidth\cv@rw{#2}%
  \ifdim\cv@rw>\z@\parbox[t]{\dimexpr\linewidth-\cv@rw-1em\relax}{\raggedright#1}\hfill#2%
  \else\parbox[t]{\linewidth}{\raggedright#1}\fi\par}\nopagebreak}

% Section heading styles: \cv@open@<style>{title} and \cv@close@<style>.
% (side: the section's content is indented by the gutter; the rule spans the full width)
\@namedef{cv@open@side}#1{\cv@hrule{\cv@dp}{\cv@dp}\nopagebreak\vspace{\cvsecgap}\gdef\cv@pending{\cv@title{#1}}%
  \setlength\leftskip{\dimexpr\cvgutter+\cv@gutsep\relax}\addtolength\linewidth{-\leftskip}}
\@namedef{cv@close@side}{\global\let\cv@pending\@empty}
% (gaps are in \cv@hem, the heading's em, like the margins in headings.css)
\@namedef{cv@open@above}#1{\cv@ifblank{#1}{}{{\cvheadingfont\cv@title{#1}\par}\nopagebreak\vspace{0.2\cv@hem}\cv@hrule{\cv@hdp}{\cv@dp}\nopagebreak\vspace{0.55\cv@hem}}}
\@namedef{cv@open@below}#1{\cv@hrule{\cv@dp}{\cv@hdp}\nopagebreak\vspace{0.45\cv@hem}\cv@ifblank{#1}{}{{\cvheadingfont\cv@title{#1}\par}\nopagebreak\vspace{0.45\cv@hem}}}
\@namedef{cv@open@band}#1{\cv@ifblank{#1}{}{\cv@padline{\cv@dp}\nointerlineskip
  {\setlength\fboxsep{0.2\cv@hem}\noindent\colorbox{cvaccent!11}{\parbox[t]{\dimexpr\linewidth-2\fboxsep\relax}{\cvheadingfont\cv@hstrut\hspace*{0.35\cv@hem}\cv@title{#1}}}\par}%
  \prevdepth=\cv@dp\nopagebreak\vspace{0.55\cv@hem}}}
\@namedef{cv@open@center}#1{\cv@ifblank{#1}{}{{\centering\cvheadingfont\cv@title{#1}\par}\nopagebreak\vspace{0.45\cv@hem}}}
\@namedef{cv@open@centered}#1{\cv@ifblank{#1}{}{{\cvheadingfont\rightskip\z@\parfillskip\z@\noindent\cv@midrule\quad\cv@title{#1}\quad\cv@midrule\par}\nopagebreak\vspace{0.55\cv@hem}}}
\@namedef{cv@open@plain}#1{\cv@ifblank{#1}{}{{\cvheadingfont\cv@title{#1}\par}\nopagebreak\vspace{0.4\cv@hem}}}
\@namedef{cv@close@above}{}\@namedef{cv@close@below}{}\@namedef{cv@close@band}{}
\@namedef{cv@close@center}{}\@namedef{cv@close@centered}{}\@namedef{cv@close@plain}{}

% \begin{cvsection}[kind=.., heading=.., layout=..]{Title}
\newif\ifcv@first
\define@key{cvsec}{kind}{\def\cv@kind{#1}}
\define@key{cvsec}{heading}{\def\cv@sh{#1}}
\define@key{cvsec}{layout}{\def\cv@sl{#1}}
\newcommand\cvdefaultlayout[2]{\@namedef{cv@layout@#1}{#2}}
\newenvironment{cvsection}[2][]{%
  \def\cv@kind{}\edef\cv@sh{\cvdefaultheading}\def\cv@sl{}%
  \setkeys{cvsec}{#1}%
  \ifx\cv@sl\@empty\ifcsname cv@layout@\cv@kind\endcsname\edef\cv@sl{\csname cv@layout@\cv@kind\endcsname}\fi\fi
  \ifcsname cv@open@\cv@sh\endcsname\else\def\cv@sh{plain}\fi
  \par\addvspace{\cvsecgap}\global\cv@firsttrue
  \csname cv@open@\cv@sh\endcsname{#2}%
}{\par\csname cv@close@\cv@sh\endcsname\par}

% Paragraph sections.
% (paragraphs after the first are 0.25em apart, like p margins in cv.css)
\newcommand\cvtext[1]{\par\noindent\cv@lead\begingroup\setlength\parskip{0.25\cv@em}#1\par\endgroup}

% Label/value sections: \begin{cvlist} \cvpair{label}{value} ... \end{cvlist}
\newcommand\cvpair[2]{\g@addto@macro\cv@pairs{\cv@pair{#1}{#2}}}
\newenvironment{cvlist}{\gdef\cv@pairs{}}{\par\interlinepenalty\@M
  \ifcsname cv@pairs@\cv@sl\endcsname\@nameuse{cv@pairs@\cv@sl}\else\@nameuse{cv@pairs@table}\fi\par}
\@namedef{cv@pairs@table}{\def\cv@pair##1##2{\cv@rowsep\cvlabelfont##1 & ##2\gdef\cv@rowsep{\\[0.3\cv@em]}}%
  \noindent\cv@lead\begin{tabularx}{\linewidth}[t]{@{}l@{\hspace{1em}}>{\raggedright\arraybackslash}X@{}}\gdef\cv@rowsep{}\cv@pairs\end{tabularx}}
\@namedef{cv@pairs@inline}{\begingroup\def\cv@pair##1##2{\par\nopagebreak\noindent\cv@lead\cv@ifblank{##1}{}{{\cvlabelfont##1:} }##2\par\setlength\parskip{0.15\cv@em}}\cv@pairs\endgroup}
\@namedef{cv@pairs@stacked}{\def\cv@pair##1##2{\par\nopagebreak\noindent\cv@lead{\cvlabelfont##1}\par\nopagebreak##2\par\nopagebreak\addvspace{0.4\cv@em}}\cv@pairs}

% Entries: \begin{cventry} fields \end{cventry}. Every field is optional.
\newcommand\cv@reset{\def\cv@etitle{}\def\cv@subtitle{}\def\cv@org{}\def\cv@location{}\def\cv@date{}%
  \def\cv@linkurl{}\def\cv@linktext{}\def\cv@degree{}\def\cv@study{}\def\cv@status{}\def\cv@gpa{}%
  \def\cv@coursework{}\def\cv@desc{}\gdef\cv@items{}\gdef\cv@custom{}}
\newcommand\entrytitle[1]{\def\cv@etitle{#1}}
\newcommand\entrysubtitle[1]{\def\cv@subtitle{#1}}
\newcommand\entryorg[1]{\def\cv@org{#1}}
\newcommand\entrylocation[1]{\def\cv@location{#1}}
\newcommand\entrydate[1]{\def\cv@date{#1}}
\newcommand\entrylink[2]{\def\cv@linkurl{#1}\def\cv@linktext{#2}}
\newcommand\entrydegree[1]{\def\cv@degree{#1}}
\newcommand\entrystudy[1]{\def\cv@study{#1}}
\newcommand\entrystatus[1]{\def\cv@status{#1}}
\newcommand\entrygpa[1]{\def\cv@gpa{#1}}
\newcommand\entrycoursework[1]{\def\cv@coursework{#1}}
\newcommand\entrydescription[1]{\def\cv@desc{#1}}
\newcommand\entrycustom[2]{\g@addto@macro\cv@custom{\cv@detail{#1}{#2}}}
\newcommand\entryitem[1]{\g@addto@macro\cv@items{\item #1}}
% (an entry is never split across pages, as in the browser)
\newenvironment{cventry}{\cv@reset}{\par
  \ifcv@first\global\cv@firstfalse\else\addvspace{\cventrygap}\fi
  \interlinepenalty\@M\@beginparpenalty\@M\@itempenalty\@M
  \cv@compose
  \ifcsname cv@entry@\cv@sl\endcsname\@nameuse{cv@entry@\cv@sl}\else\@nameuse{cv@entry@standard}\fi\par}

% Title: the title, or "degree in field of study" for education.
\newcommand\cv@compose{\ifx\cv@etitle\@empty
  \ifx\cv@degree\@empty\let\cv@thetitle\cv@study\else\ifx\cv@study\@empty\let\cv@thetitle\cv@degree
  \else\def\cv@thetitle{\cv@degree\ in \cv@study}\fi\fi\else\let\cv@thetitle\cv@etitle\fi}
\newcommand\cv@sub{\ifx\cv@subtitle\@empty\else\ {\color{cvmuted}\cv@subtitle}\fi
  \ifx\cv@status\@empty\else\ {\color{cvmuted}(\MakeLowercase{\cv@status})}\fi}
\newcommand\cv@link{\ifx\cv@linktext\@empty\else\ {\color{cvmuted}\ifx\cv@linkurl\@empty\cv@linktext\else\href{\cv@linkurl}{\cv@linktext}\fi}\fi}
\newif\ifcv@titleline
\newcommand\cv@checktitle{\cv@titlelinefalse
  \ifx\cv@thetitle\@empty\else\cv@titlelinetrue\fi\ifx\cv@subtitle\@empty\else\cv@titlelinetrue\fi
  \ifx\cv@status\@empty\else\cv@titlelinetrue\fi\ifx\cv@linktext\@empty\else\cv@titlelinetrue\fi
  \ifx\cv@date\@empty\else\cv@titlelinetrue\fi}
\def\cv@educationkind{education}
\newcommand\cv@roleshape{\ifx\cv@kind\cv@educationkind\cveducationroleshape\else\cvroleshape\fi}
\newcommand\cv@detail[2]{\par\nopagebreak\vspace{0.2\cv@em}\noindent\cv@lead\cv@ifblank{#1}{}{\textbf{#1:} }#2\par}
\newcommand\cv@details{%
  \ifx\cv@desc\@empty\else\par\nopagebreak\vspace{0.25\cv@em}\noindent\cv@lead\begingroup\setlength\parskip{0.25\cv@em}\cv@desc\par\endgroup\fi
  \ifx\cv@gpa\@empty\else\cv@detail{GPA}{\cv@gpa}\fi
  \ifx\cv@coursework\@empty\else\cv@detail{Relevant coursework}{\cv@coursework}\fi
  \cv@custom
  \ifx\cv@items\@empty\else\begin{itemize}\cv@items\end{itemize}\fi}

% Entry layouts: \cv@entry@<layout>.
\@namedef{cv@entry@standard}{\cv@checktitle
  \ifcv@titleline\cv@row{{\bfseries\cv@thetitle}\cv@sub\cv@link}{\cv@when{\cv@date}}\fi
  \ifx\cv@org\@empty\ifx\cv@location\@empty\else\cv@row{}{\cv@when{\cv@location}}\fi
  \else\cv@row{{\color{cvmuted}\cv@org}}{\cv@when{\cv@location}}\fi
  \cv@details}
\@namedef{cv@entry@org-first}{\ifx\cv@org\@empty\@nameuse{cv@entry@standard}\else
  \cv@row{{\bfseries\cvorgcase{\cv@org}}}{\cv@when{\cv@location}}%
  \cv@checktitle\ifcv@titleline\cv@row{{\cv@roleshape\cv@thetitle\cv@sub\cv@link}}{\cv@when{\cv@date}}\fi
  \cv@details\fi}
\@namedef{cv@entry@compact}{%
  \cv@row{{\bfseries\cv@thetitle}\cv@sub{\color{cvmuted}%
    \ifx\cv@org\@empty\else\ifx\cv@thetitle\@empty\else, \fi\cv@org\fi
    \ifx\cv@location\@empty\else\ifx\cv@org\@empty\ifx\cv@thetitle\@empty\else, \fi\else, \fi\cv@location\fi}\cv@link}{\cv@when{\cv@date}}%
  \cv@details}
\@namedef{cv@entry@timeline}{\par\noindent\cv@lead
  \parbox[t]{7.5em}{\raggedright\color{cvmuted}\cv@date\ifx\cv@location\@empty\else\\\cv@location\fi}\hspace{1em}%
  \parbox[t]{\dimexpr\linewidth-8.5em\relax}{\raggedright\cv@checktitle
    \ifcv@titleline{\bfseries\cv@thetitle}\cv@sub\cv@link\par\fi
    \ifx\cv@org\@empty\else{\color{cvmuted}\cv@org}\par\fi
    \cv@details}\par}
`;

	function header(x, fs) {
		const pt = (n) => num(n) + 'pt';
		const lh = x.lineHeight;
		const name = fs * x.name;
		const headline = fs * x.headline;
		const afterName = x.nameMargin * name; // h1 margin-bottom
		// TeX spaces lines by the lower line's baselineskip; the browser by each line's own box.
		const nameDp = below(1.15) * name;
		const headlineDp = below(lh) * headline;
		const bodyDp = below(lh) * fs;
		const bar = x.accentBar
			? L`\vspace*{-\topskip}\noindent{\color{cvaccent}\rule{${pt(3 * fs)}}{${pt(0.3 * fs)}}}\par\nointerlineskip\vspace{${pt(0.9 * fs)}}` + '\n  '
			: '';
		const nameLine = L`{\cvnamefont\rule{0pt}{${pt(above(1.15) * name)}}\cv@name\par}`;
		const headlineLine = L`\ifx\cv@headline\@empty\else\vspace{${pt(afterName + x.headlineTop * headline + nameDp - headlineDp)}}{\cvheadlinefont\cv@headline\par}\fi`;
		const contactGap = L`\ifx\cv@headline\@empty${pt(afterName + nameDp - bodyDp)}\else${pt(x.headlineMargin * headline + headlineDp - bodyDp)}\fi`;
		const end = L`\par\addvspace{${pt(1.3 * x.secGap * fs)}}`;
		if (x.align === 'split') {
			return L`\newcommand\makecvheader{%
  \noindent\begin{minipage}[b]{0.58\linewidth}\raggedright
    ` + nameLine + headlineLine + L`
  \end{minipage}\hfill
  \begin{minipage}[b]{0.4\linewidth}\raggedleft\color{cvmuted}\cv@contacts\end{minipage}` + end + '}';
		}
		const align = x.align === 'center' ? L`\centering` : L`\raggedright`;
		return L`\newcommand\makecvheader{{` + align + '\n  ' + bar + nameLine + L`
  ` + headlineLine + L`
  \ifx\cv@contacts\@empty\else\vspace{` + contactGap + L`}{\color{cvmuted}\cv@contacts\par}\fi
  \par}` + end + '}';
	}

	/* The format's look, as commands the engine uses. */
	function look(cv, x, format) {
		const s = cv.settings;
		const fs = s.fontSize;
		const lh = x.lineHeight;
		const hs = fs * x.headingSize;
		const nameFont = size(fs * x.name, 1.15) + (x.nameBold ? '\\bfseries' : '\\mdseries') + (x.nameSmallCaps ? '\\scshape' : '');
		const headlineFont =
			size(fs * x.headline, lh) + (x.headlineAccent ? '\\color{cvaccent}' : x.headlineMuted ? '\\color{cvmuted}' : '') + (x.headlineItalic ? '\\itshape' : '');
		const headingFont = size(fs * x.headingSize, lh) + (x.headingBold ? '\\bfseries' : '');
		const headingCase = { none: '#1', upper: '\\MakeUppercase{#1}', smallcaps: '\\textsc{#1}' }[x.headingCase];
		const sep = { space: '\\hskip 1.5em plus 0.5em\\relax', bullet: '\\hskip 0.5em\\textbullet\\hskip 0.5em\\relax', line: '\\\\' }[x.align === 'split' ? 'line' : x.contactSep];
		const layouts = Object.keys(V.KINDS)
			.map((k) => `\\cvdefaultlayout{${k}}{${V.layoutFor(k, s.format)}}`)
			.join('\n');
		return `% ---------- Look of the "${format.name}" format ----------
\\renewcommand\\normalsize{${size(fs, lh)}}
\\newcommand\\cvnamefont{${nameFont}}
\\newcommand\\cvheadlinefont{${headlineFont}}
\\newcommand\\cvheadingfont{${headingFont}}
\\newcommand\\cvheadingcase[1]{${headingCase}}
\\newcommand\\cvlabelfont{\\bfseries}
\\newcommand\\cvorgcase[1]{${x.orgCaps ? '\\MakeUppercase{#1}' : '#1'}}
\\newcommand\\cvroleshape{\\itshape}
\\newcommand\\cveducationroleshape{${x.educationUpright ? '\\upshape' : '\\itshape'}}
\\newcommand\\cvcontactsep{${sep}}
\\newlength\\cv@em \\setlength\\cv@em{${num(fs)}pt} % 1em of body text
\\newlength\\cv@hem \\setlength\\cv@hem{${num(hs)}pt} % 1em of section headings
% Room under a line's baseline (and over it, for headings) in the browser's line boxes
\\newlength\\cv@dp \\setlength\\cv@dp{${num(below(lh) * fs)}pt}
\\newlength\\cv@hdp \\setlength\\cv@hdp{${num(below(lh) * hs)}pt}
\\newlength\\cv@hb \\setlength\\cv@hb{${num(above(lh) * hs)}pt}
\\setlength\\topskip{${num(above(lh) * fs)}pt} % first baseline of a page
\\newcommand\\cvsecgap{${num(x.secGap * fs)}pt}
\\newcommand\\cventrygap{${num(x.entryGap * fs)}pt}
\\newcommand\\cvgutter{${num(x.gutter * fs)}pt}
\\setlist[itemize]{leftmargin=${x.listIndent}em, labelsep=0.45em, topsep=${num(x.listTop * fs)}pt, itemsep=${num(x.listGap * fs)}pt, parsep=0pt, partopsep=0pt, label={\\color{cvaccent}\\textbullet}}
\\newcommand\\cvdefaultheading{${s.heading}}
% Layout of sections that don't choose one, by section kind
${layouts}
${header(x, fs)}
\\makeatother`;
	}

	/* PDF properties (title, author, subject, keywords), from V.pdfMeta in check.js. */
	function pdfInfo(cv) {
		const m = V.pdfMeta(cv);
		const v = (t) => tex(t).replace(/,/g, '{,}');
		return [
			`pdftitle={${v(m.title)}}`,
			m.author && `pdfauthor={${v(m.author)}}`,
			m.subject && `pdfsubject={${v(m.subject)}}`,
			m.keywords.length && `pdfkeywords={${m.keywords.map(v).join(', ')}}`,
			'pdfcreator={Vitae}',
			'pdflang={en}',
		]
			.filter(Boolean)
			.join(', ');
	}

	function preamble(cv) {
		const s = cv.settings;
		const format = V.format(s.format);
		const x = { ...V.LATEX_BASE, ...(format.latex || {}) };
		x.colors = { ...V.LATEX_BASE.colors, ...((format.latex || {}).colors || {}) };
		const font = V.font(s.font);
		const m = format.margins || V.DEFAULT_MARGINS;
		const who = cv.name.trim() ? `${cv.name.trim()}, CV` : 'CV';
		return `% !TeX program = pdflatex
% ${who.replace(/[\r\n%]/g, ' ')}. Written with Vitae.
%
% The content is at the end, between \\begin{document} and \\end{document}: one command per field.
% Edit it freely, but keep the command names so Vitae can read the file back.
% Everything above it draws the design you picked; you rarely need to touch it.
\\documentclass{article}
\\usepackage{iftex}
\\ifPDFTeX
  \\usepackage[T1]{fontenc}
  \\usepackage[utf8]{inputenc}
  \\input{glyphtounicode}\\pdfgentounicode=1 % text copied or read by software comes out right (fi, ff, accents)
\\fi
${font.latex} % font: ${font.name}
% (bottom: the ${m.v}mm margin plus the room under the last line, which the browser counts as part of the page)
\\usepackage[${s.paper === 'a4' ? 'a4paper' : 'letterpaper'}, top=${m.v}mm, bottom=${num(m.v + below(x.lineHeight) * s.fontSize * 25.4 / 72.27)}mm, left=${m.h}mm, right=${m.h}mm]{geometry}
\\usepackage{xcolor}
\\usepackage{array, tabularx}
\\usepackage{enumitem}
\\usepackage{keyval}
\\usepackage{amssymb}
\\usepackage[hidelinks]{hyperref}
\\hypersetup{${pdfInfo(cv)}}

% Design chosen in Vitae (Vitae reads this line back; LaTeX ignores it)
\\newcommand\\cvsettings[1]{}
\\cvsettings{format=${s.format}, font=${s.font}, size=${s.fontSize}, headings=${s.heading}, paper=${s.paper}, pagelimit=${s.pageLimit}, accent=${hex(s.accent)}}

\\definecolor{cvaccent}{HTML}{${hex(s.accent)}}
\\definecolor{cvink}{HTML}{${x.colors.ink}}
\\definecolor{cvmuted}{HTML}{${x.colors.muted}}
\\definecolor{cvrule}{HTML}{${x.colors.rule}}

${ENGINE}
${look(cv, x, format)}
`;
	}

	/* ---------- document body ---------- */

	function entry(e) {
		const out = [];
		const field = (cmd, value) => value.trim() && out.push(`  \\${cmd}{${inline(value)}}`);
		field('entrytitle', e.title);
		field('entrydegree', e.degree);
		field('entrystudy', e.field);
		field('entrysubtitle', e.subtitle);
		if (e.status.trim()) out.push(`  \\entrystatus{${tex(e.status.trim())}}`);
		field('entryorg', e.org);
		field('entrylocation', e.location);
		field('entrydate', e.date);
		if (e.link.trim()) {
			const href = V.linkHref(e.link);
			out.push(`  \\entrylink{${href ? texUrl(href) : ''}}{${tex(V.bareUrl(e.link.trim()))}}`);
		}
		field('entrygpa', e.gpa);
		field('entrycoursework', e.coursework);
		if (e.description.trim()) out.push(`  \\entrydescription{${paragraphs(e.description)}}`);
		for (const x of e.extra) if (!V.isBlank(x)) out.push(`  \\entrycustom{${inline(x.label)}}{${inline(x.value)}}`);
		for (const b of e.bullets) if (b.trim()) out.push(`  \\entryitem{${inline(b)}}`);
		return `\\begin{cventry}\n${out.join('\n')}\n\\end{cventry}`;
	}

	function section(s) {
		const opts = [`kind=${s.kind}`];
		if (s.heading) opts.push(`heading=${s.heading}`);
		if (s.layout) opts.push(`layout=${s.layout}`);
		let body;
		if (s.type === 'text') body = `\\cvtext{${paragraphs(s.text)}}`;
		else if (s.type === 'pairs') {
			const rows = s.items.filter((p) => !V.isBlank(p)).map((p) => `  \\cvpair{${inline(p.label)}}{${inline(p.value)}}`);
			body = `\\begin{cvlist}\n${rows.join('\n')}\n\\end{cvlist}`;
		} else body = s.items.filter((e) => !V.isBlank(e)).map(entry).join('\n\n');
		return `\\begin{cvsection}[${opts.join(', ')}]{${inline(s.title)}}\n${body}\n\\end{cvsection}`;
	}

	function body(cv) {
		const out = [];
		if (cv.name.trim()) out.push(`\\cvname{${tex(cv.name.trim())}}`);
		if (cv.headline.trim()) out.push(`\\cvheadline{${inline(cv.headline)}}`);
		for (const c of cv.contact) if (c.trim()) out.push(`\\cvcontact{${contact(c)}}`);
		if (out.length) out.push('\\makecvheader');
		const sections = cv.sections.filter((s) => !V.isBlankSection(s)).map(section);
		return `\\begin{document}\n\n${out.join('\n')}\n\n${sections.join('\n\n')}\n\n\\end{document}\n`;
	}

	V.toLatex = (cv) => preamble(cv) + '\n' + body(cv);

	/* "Alex Morgan" -> "Alex-Morgan-CV.tex" */
	V.latexFileName = (cv) => {
		const base = cv.name
			.trim()
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.replace(/[^\w]+/g, '-')
			.replace(/^-|-$/g, '');
		return (base ? base + '-' : '') + 'CV.tex';
	};
})();
