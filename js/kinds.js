/* Section types offered in "Add a section", the fields each one shows, and content layouts.
   Every entry-type section stores the same entry shape (see data.js); a kind only decides which
   fields the editor shows and how they're labelled. */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	const field = (key, label, placeholder = '', extra = {}) => ({ key, label, placeholder, ...extra });
	const dates = (label = 'Dates', placeholder = 'Jan 2024 – Present') => field('date', label, placeholder, { half: true });
	const location = field('location', 'Location', 'City, Country', { half: true });
	const description = field('description', 'Description', 'Optional paragraph', { input: 'textarea', rows: 2 });
	const bullets = (label = 'Bullet points') => field('bullets', label, '', { input: 'lines', rows: 4, hint: 'One bullet per line.' });
	const link = field('link', 'Link', 'Optional, e.g. github.com/you/project');

	V.KINDS = {
		profile: { type: 'text', name: 'Profile', title: 'Profile', placeholder: 'Two or three sentences on who you are and what you are looking for.' },
		experience: {
			type: 'entries',
			name: 'Experience',
			title: 'Experience',
			item: 'position',
			layout: 'standard',
			fields: [field('title', 'Role', 'e.g. Software Engineer'), field('org', 'Company', 'Company name'), dates(), location, description, bullets('Achievements')],
		},
		education: {
			type: 'entries',
			name: 'Education',
			title: 'Education',
			item: 'degree',
			layout: 'standard',
			fields: [
				field('degree', 'Degree', 'Pick from the list or type your own', { input: 'combo', list: 'degrees' }),
				field('field', 'Field of study', 'e.g. Computer Science'),
				field('org', 'Institution', 'University or school'),
				dates('Dates', '2023 – 2027'),
				location,
				field('status', 'Status', '', {
					input: 'select',
					half: true,
					options: [
						['', 'Not shown'],
						['In progress', 'In progress'],
						['Expected', 'Expected'],
						['Completed', 'Completed'],
					],
				}),
				field('gpa', 'GPA or grade', 'e.g. 3.8 / 4.0', { half: true }),
				field('coursework', 'Relevant coursework', 'Course names, separated by commas', { input: 'textarea', rows: 2 }),
				bullets('Highlights'),
			],
		},
		projects: {
			type: 'entries',
			name: 'Projects',
			title: 'Projects',
			item: 'project',
			layout: 'standard',
			fields: [field('title', 'Project name'), field('subtitle', 'Role or stack', 'Optional, shown in grey after the name'), link, dates('Dates', '2025'), location, description, bullets()],
		},
		skills: { type: 'pairs', name: 'Skills', title: 'Skills', item: 'row', layout: 'table', label: ['Category', 'e.g. Languages'], value: ['Skills', 'e.g. C, Python, SQL'] },
		languages: {
			type: 'pairs',
			name: 'Languages',
			title: 'Languages',
			item: 'language',
			layout: 'table',
			label: ['Language', 'e.g. Spanish'],
			value: ['Level', 'Pick or type a level'],
			valueList: 'language-levels',
		},
		certifications: {
			type: 'entries',
			name: 'Certifications',
			title: 'Certifications',
			item: 'certification',
			layout: 'compact',
			fields: [field('title', 'Certification'), field('org', 'Issuer', 'e.g. Cisco Networking Academy'), dates('Date', '2025'), link, description],
		},
		awards: {
			type: 'entries',
			name: 'Awards',
			title: 'Honors and awards',
			item: 'award',
			layout: 'standard',
			fields: [field('title', 'Award', 'e.g. 1st place, National Hackathon'), field('org', 'Awarded by'), dates('Date', 'Nov 2026'), location, description, bullets()],
		},
		volunteering: {
			type: 'entries',
			name: 'Volunteering',
			title: 'Volunteering',
			item: 'role',
			layout: 'standard',
			fields: [field('title', 'Role'), field('org', 'Organization'), dates(), location, description, bullets()],
		},
		publications: {
			type: 'entries',
			name: 'Publications',
			title: 'Publications',
			item: 'publication',
			layout: 'standard',
			fields: [field('title', 'Title'), field('subtitle', 'Authors', 'e.g. A. Morgan, J. Lee'), field('org', 'Venue or journal'), dates('Year', '2026'), link],
		},
		interests: { type: 'text', name: 'Interests', title: 'Interests', placeholder: 'e.g. Amateur radio, climbing, 3D printing.' },
		flexible: {
			type: 'entries',
			name: 'Flexible',
			title: '',
			item: 'entry',
			layout: 'standard',
			fields: [
				field('title', 'Title'),
				field('subtitle', 'Subtitle', 'Optional, shown in grey after the title'),
				field('org', 'Organization'),
				dates(),
				location,
				link,
				description,
				field('extra', 'Your own fields', '', { input: 'extra', hint: 'Each one prints as “Label: value”.' }),
				bullets(),
			],
		},
	};

	V.KIND_GROUPS = [
		['Common', ['profile', 'experience', 'education', 'projects', 'skills', 'languages']],
		['More', ['certifications', 'awards', 'volunteering', 'publications', 'interests']],
		['Your own', ['flexible']],
	];

	/* Words a section title contains, by kind: the Check tab uses them to spot titles screening software
	   won't recognize, and LaTeX import to tell what a section is. Listed in matching order
	   ("Volunteer work" is volunteering, "Programming languages" is skills). */
	V.TITLE_WORDS = {
		profile: ['profile', 'summary', 'about', 'objective', 'statement', 'overview'],
		volunteering: ['volunteer', 'community', 'leadership', 'activities', 'service', 'extracurricular'],
		publications: ['publication', 'paper', 'research', 'talk', 'presentation'],
		projects: ['project', 'portfolio'],
		education: ['education', 'academic', 'qualification', 'studies', 'coursework', 'training'],
		certifications: ['certif', 'licen', 'course', 'credential', 'training'],
		skills: ['skill', 'competenc', 'technolog', 'tools', 'expertise', 'stack', 'technical', 'programming'],
		languages: ['language'],
		awards: ['award', 'honor', 'honour', 'achievement', 'prize', 'distinction'],
		interests: ['interest', 'hobbies', 'hobby'],
		experience: ['experience', 'employment', 'work', 'career', 'positions'],
	};

	/* The kind a section title suggests, or '' when it says nothing recognizable. */
	V.kindFromTitle = function (title) {
		const t = String(title || '').toLowerCase();
		for (const [kind, words] of Object.entries(V.TITLE_WORDS)) if (words.some((w) => t.includes(w))) return kind;
		return '';
	};

	/* Suggestions for combo boxes (type anything, or pick one). */
	V.DATALISTS = {
		degrees: [
			'High school diploma',
			'Technical degree',
			'Associate degree',
			'Bachelor of Science',
			'Bachelor of Engineering',
			'Bachelor of Arts',
			'Master of Science',
			'Master of Engineering',
			'Master of Arts',
			'Master of Business Administration',
			'Doctor of Philosophy',
			'Postgraduate diploma',
			'Certificate',
		],
		'language-levels': ['Native', 'Fluent', 'Professional', 'Conversational', 'Basic', 'C2 (proficient)', 'C1 (advanced)', 'B2 (upper intermediate)', 'B1 (intermediate)', 'A2 (elementary)'],
	};

	/* Content layouts each section can choose. Markup for each is in render.js, styles in cv.css. */
	V.LAYOUTS = {
		entries: [
			['standard', 'Title first'],
			['org-first', 'Organization first'],
			['compact', 'One line'],
			['timeline', 'Dates on the left'],
		],
		pairs: [
			['table', 'Table'],
			['inline', 'Inline'],
			['stacked', 'Stacked'],
		],
		text: [],
	};

	V.kind = (id) => V.KINDS[id] || V.KINDS.flexible;
})();
