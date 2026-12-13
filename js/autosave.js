/* Autosave to a .tex file on the computer, through the File System Access API (Chrome, Edge and
   other Chromium browsers; Firefox and Safari don't offer it).

   V.createFileSave({ text, fileName, onChange }) -> controller
     text()       the LaTeX to write (V.toLatex of the current CV)
     fileName()   suggested name for a new file
     onChange()   called whenever state changes, to redraw the status
   controller.state: { mode, name, savedAt, error }
     mode: 'unsupported' | 'off' | 'resume' (a file from an earlier visit, waiting for a click)
           | 'offer' (a file just imported, which can be autosaved to) | 'on' | 'saving'
           | 'conflict' (the file changed outside Vitae) | 'error'

   The file is never overwritten with changes made elsewhere: before each write it is read back and
   compared with what Vitae last wrote. The link is remembered (IndexedDB) so a reload can resume it. */
(function () {
	const V = (window.Vitae = window.Vitae || {});

	V.fileSaveSupported = () => typeof window.showSaveFilePicker === 'function';

	/* ---------- a tiny key/value store: file handles can't go in localStorage ---------- */
	const DB = 'vitae';
	const STORE = 'kv';
	function db() {
		return new Promise((resolve, reject) => {
			const req = indexedDB.open(DB, 1);
			req.onupgradeneeded = () => req.result.createObjectStore(STORE);
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => reject(req.error);
		});
	}
	async function kv(mode, fn) {
		const d = await db();
		return new Promise((resolve, reject) => {
			const tx = d.transaction(STORE, mode);
			const req = fn(tx.objectStore(STORE));
			tx.oncomplete = () => resolve(req && req.result);
			tx.onerror = () => reject(tx.error);
		});
	}
	const store = {
		get: (k) => kv('readonly', (s) => s.get(k)).catch(() => undefined),
		set: (k, v) => kv('readwrite', (s) => s.put(v, k)).catch(() => {}),
		del: (k) => kv('readwrite', (s) => s.delete(k)).catch(() => {}),
	};
	const KEY = 'autosave';

	/* FNV-1a: enough to tell whether the file still holds what Vitae wrote. */
	function hash(s) {
		let h = 0x811c9dc5;
		for (let i = 0; i < s.length; i++) {
			h ^= s.charCodeAt(i);
			h = Math.imul(h, 0x01000193);
		}
		return (h >>> 0).toString(16) + ':' + s.length;
	}

	const TEX_TYPES = [{ description: 'LaTeX file', accept: { 'application/x-tex': ['.tex'] } }];
	const WRITE_DELAY = 1200;

	V.createFileSave = function ({ text, fileName, onChange }) {
		const state = { mode: V.fileSaveSupported() ? 'off' : 'unsupported', name: '', savedAt: null, error: '' };
		let handle = null;
		let lastHash = ''; // hash of what Vitae last wrote (or read) in the file
		let timer = null;
		let writing = false;
		let again = false;

		const set = (patch) => {
			Object.assign(state, patch);
			onChange(state);
		};
		const remember = () => store.set(KEY, { handle, hash: lastHash });

		async function permitted(ask) {
			const opts = { mode: 'readwrite' };
			if ((await handle.queryPermission(opts)) === 'granted') return true;
			return ask && (await handle.requestPermission(opts)) === 'granted';
		}

		/* Write now, unless the file changed outside Vitae since the last write. */
		async function write() {
			if (!handle || (state.mode !== 'on' && state.mode !== 'saving')) return;
			if (writing) {
				again = true;
				return;
			}
			writing = true;
			set({ mode: 'saving' });
			try {
				const current = await (await handle.getFile()).text();
				if (lastHash && hash(current) !== lastHash) {
					writing = false;
					return set({ mode: 'conflict', outside: current });
				}
				const content = text();
				const w = await handle.createWritable();
				await w.write(content);
				await w.close();
				lastHash = hash(content);
				remember();
				set({ mode: 'on', savedAt: new Date(), error: '' });
			} catch (err) {
				set({ mode: 'error', error: err && err.name === 'NotFoundError' ? 'the file was moved or deleted' : (err && err.message) || 'unknown error' });
			}
			writing = false;
			if (again) {
				again = false;
				write();
			}
		}

		const api = {
			state,

			/* The CV changed: write soon. */
			changed() {
				if (state.mode !== 'on' && state.mode !== 'saving') return;
				clearTimeout(timer);
				timer = setTimeout(write, WRITE_DELAY);
			},

			/* Before the page goes away: write what's pending. */
			flush() {
				if (timer) {
					clearTimeout(timer);
					timer = null;
					write();
				}
			},

			/* "Autosave to a file": pick a new (or existing) file and write the CV into it. */
			async start() {
				let h;
				try {
					h = await window.showSaveFilePicker({ suggestedName: fileName(), types: TEX_TYPES });
				} catch (err) {
					return; // the picker was closed
				}
				handle = h;
				lastHash = ''; // the person chose to replace this file's content
				set({ mode: 'on', name: h.name, savedAt: null, error: '' });
				await write();
			},

			/* A file was just imported from this handle: offer to keep saving into it. */
			offer(h, content) {
				if (!h || state.mode === 'unsupported') return;
				handle = h;
				lastHash = hash(content);
				set({ mode: 'offer', name: h.name, savedAt: null, error: '' });
			},

			/* Turn on an offered or remembered file (needs a click: the browser asks for permission). */
			async resume() {
				if (!handle) return;
				try {
					if (!(await permitted(true))) return set({ mode: 'error', error: 'the browser was not allowed to save to it' });
				} catch (err) {
					return set({ mode: 'error', error: (err && err.message) || 'no permission' });
				}
				set({ mode: 'on', error: '' });
				await write();
			},

			/* Stop writing to the file (it keeps what it has). */
			stop() {
				clearTimeout(timer);
				timer = null;
				handle = null;
				lastHash = '';
				store.del(KEY);
				set({ mode: V.fileSaveSupported() ? 'off' : 'unsupported', name: '', savedAt: null, error: '', outside: '' });
			},

			/* The file changed outside Vitae: overwrite it with Vitae's version. */
			async overwrite() {
				lastHash = '';
				set({ mode: 'on', outside: '' });
				await write();
			},

			/* The file changed outside Vitae: its content, to import instead. */
			takeOutside() {
				const content = state.outside || '';
				lastHash = hash(content);
				set({ mode: 'on', outside: '' });
				remember();
				return content;
			},

			/* The linked file now holds this content (it was just imported from it). */
			synced(content) {
				lastHash = hash(content);
				if (state.mode === 'on' || state.mode === 'saving') remember();
			},

			isSameFile: async (h) => Boolean(handle && h && (await handle.isSameEntry(h))),

			/* On page load: pick up the file autosaved to last time. */
			async restore() {
				if (state.mode === 'unsupported') return;
				const saved = await store.get(KEY);
				if (!saved || !saved.handle) return;
				handle = saved.handle;
				lastHash = saved.hash || '';
				set({ mode: 'resume', name: handle.name });
				// Chrome may still hold the permission from last time: then no click is needed.
				try {
					if (await permitted(false)) {
						set({ mode: 'on' });
						await write();
					}
				} catch (err) {}
			},
		};
		return api;
	};

	/* Open a .tex file and keep its handle, so it can be autosaved to after importing. */
	V.openTexFile = async function () {
		const [h] = await window.showOpenFilePicker({ types: TEX_TYPES, excludeAcceptAllOption: false });
		return { handle: h, file: await h.getFile() };
	};
})();
