/* Builds the Design tab. Every control is a named radio (or the custom color input); main.js applies changes. */
(function () {
	const V = (window.Vitae = window.Vitae || {});
	const esc = V.esc;

	const radio = (name, value, current, extra = '') =>
		`<input type="radio" class="sr" name="${name}" value="${esc(String(value))}"${String(value) === String(current) ? ' checked' : ''}${extra}>`;

	function group(legend, body, hint = '') {
		return `<fieldset class="d-group"><legend>${legend}</legend>${body}${hint ? `<p class="hint">${hint}</p>` : ''}</fieldset>`;
	}

	function segmented(name, list, current) {
		return `<div class="segmented">${list.map(([v, l]) => `<label class="seg">${radio(name, v, current)}<span>${esc(l)}</span></label>`).join('')}</div>`;
	}

	/* A tiny section rendered with the real CV styles, so each heading option shows its actual look. */
	function headingSample(id, s) {
		return `<div class="mini cv" data-format="${s.format}" style="font-family:${esc(V.fontStack(s.font))};--accent:${s.accent}" aria-hidden="true">
			<section data-heading="${id}"><div class="keep"><h2>Experience</h2><div class="mini-line"></div><div class="mini-line short"></div></div></section>
		</div>`;
	}

	V.renderDesign = function (cv) {
		const s = cv.settings;
		const sample = esc(cv.name.trim() || 'Alex Morgan');

		const formats = V.FORMATS.map(
			(f) => `<label class="opt format-opt">${radio('format', f.id, s.format)}<span class="opt-name">${esc(f.name)}</span><span class="opt-desc">${esc(f.description)}</span></label>`
		).join('');

		const fonts = V.FONTS.map(
			(f) => `<label class="opt font-opt" style="font-family:${esc(V.fontStack(f.id))}">${radio('font', f.id, s.font)}
				<span class="font-sample">${sample}</span>
				<span class="font-line">Team lead, 2021 – 2024</span>
				<span class="opt-desc">${esc(f.name)}</span>
			</label>`
		).join('');

		const headings = V.HEADINGS.map(
			([id, name]) => `<label class="opt heading-opt">${radio('heading', id, s.heading)}${headingSample(id, s)}<span class="opt-desc">${esc(name)}</span></label>`
		).join('');

		const presets = V.ACCENTS.some(([c]) => c === s.accent);
		const swatches = V.ACCENTS.map(
			([c, name]) => `<label class="swatch" title="${name}">${radio('accent', c, s.accent, ` aria-label="${name}"`)}<span style="background:${c}"></span></label>`
		).join('');

		return `<div class="design">
			${group('Format', `<div class="formats">${formats}</div>`, 'Picking a format also sets its font, headings, text size and color. You can change each one below. Sections left on Default layout follow the format.')}
			${group('Font', `<div class="fonts">${fonts}</div>`)}
			${group('Text size', segmented('fontSize', V.FONT_SIZES.map((n) => [n, n + ' pt']), s.fontSize))}
			${group('Section headings', `<div class="headings">${headings}</div>`, 'Any section can use a different style: open it in the Content tab.')}
			${group('Page limit', segmented('pageLimit', V.PAGE_LIMITS, s.pageLimit), 'When the CV runs past the limit, adding new items is paused until you shorten it.')}
			${group('Paper', segmented('paper', Object.entries(V.PAPERS).map(([id, p]) => [id, p.name]), s.paper))}
			${group(
				'Color',
				`<div class="swatches">${swatches}
					<label class="swatch custom${presets ? '' : ' active'}" title="Custom color"><input type="color" id="accent-custom" value="${s.accent}" aria-label="Custom color"><span>Custom</span></label>
				</div>`
			)}
		</div>`;
	};
})();
