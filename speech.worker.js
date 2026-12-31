// The speech worker: runs the TinyASR engine off the page's thread. It downloads the models it needs from Hugging Face,
// keeps them in the browser's cache, and turns one dictation's sound into words at a time.

const RATE = 16000;
/** How much speech the language is detected from: the first try, the wait before another, the last one. */
const DETECT_FIRST = 2.5 * RATE;
const DETECT_AGAIN = 1.5 * RATE;
const DETECT_LAST = 5 * RATE;
/** How sure an early detection must be. */
const SURE = 0.5;

/** The models' exact version: another one may not fit the engine. */
const REVISION = "7a22af6ecb5b28aab96afb92be6b528b079a4d7d";
const MODELS = `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${REVISION}/models/`;
const CACHES = "geronimo.tinyasr:";
const CACHE = `${CACHES}${REVISION}`;

/** A tiny module with one relaxed SIMD instruction: valid only where the browser knows it. */
const RELAXED_PROBE = new Uint8Array([
	0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 61, 1, 59, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0,
	0, 0, 0, 0, 0, 0, 0, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0,
	0, 0, 0, 0, 0, 0, 0, 253, 147, 2, 11,
]);

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** A download that failed. */
class DownloadError extends Error {}

/** The page's addresses of the engine, and the model of each language. */
let setup;
/** The dictation under way: its sound not yet heard, its session in the engine, what it waits for. */
let run;

self.onmessage = ({ data }) => {
	if (data.kind === "setup") {
		setup = data;
		return;
	}
	if (data.kind === "start") {
		drop();
		run = {
			id: data.id,
			languages: data.languages,
			language: data.languages.length === 1 ? data.languages[0] : null,
			sound: new Float32Array(RATE * 8),
			length: 0,
			detectAt: DETECT_FIRST,
			session: 0,
			busy: false,
			finished: false,
		};
	} else if (data.id !== run?.id) return;
	else if (data.kind === "push") append(run, data.pcm);
	else if (data.kind === "finish") run.finished = true;
	else {
		drop();
		return;
	}
	advance(run);
};

function say(of, event) {
	if (of === run) self.postMessage({ id: of.id, event });
}

/** Ends the dictation under way. */
function drop() {
	if (run?.session) engine.tinyasr_session_free(run.session);
	run = undefined;
}

/** Takes `of` as far as its sound goes; called again while it waits for a model, it leaves that call to go on. */
async function advance(of) {
	if (of.busy) return;
	of.busy = true;
	try {
		if (of.language === null) {
			await loadDetector(of);
			if (of !== run) return;
			say(of, { kind: "listening" });
			detect(of);
			if (of.language === null) {
				if (of.finished) end(of);
				return;
			}
		}
		if (!of.session) {
			await loadModel(of);
			if (of !== run) return;
			of.session = openSession(of.language);
			say(of, { kind: "listening" });
		}
		hear(of);
		if (of.finished) end(of);
	} catch (error) {
		if (of !== run) return;
		console.error("tinyasr:", error);
		say(of, { kind: "failed", problem: error instanceof DownloadError ? "downloadFailed" : "engineFailed" });
		drop();
	} finally {
		of.busy = false;
	}
}

/** Says that `of` is done. */
function end(of) {
	say(of, { kind: "done" });
	drop();
}

// The dictation's sound.

function append(of, pcm) {
	if (of.length + pcm.length > of.sound.length) {
		const grown = new Float32Array(Math.max(of.sound.length * 2, of.length + pcm.length));
		grown.set(of.sound.subarray(0, of.length));
		of.sound = grown;
	}
	of.sound.set(pcm, of.length);
	of.length += pcm.length;
}

/** Forgets the first `count` samples. */
function forget(of, count) {
	of.sound.copyWithin(0, count, of.length);
	of.length -= count;
}

/** Sets the language of `of` once enough speech was heard to tell. */
function detect(of) {
	if (of.length === 0 || (of.length < of.detectAt && !of.finished)) return;
	const found = detectedLanguage(of.sound.subarray(0, of.length), of.languages);
	if (found === undefined) {
		// Only silence so far: keep the last second, a word may have begun in it.
		if (of.length > RATE) forget(of, of.length - RATE);
		of.detectAt = DETECT_FIRST;
	} else if (found.sure >= SURE || of.finished || of.length >= DETECT_LAST) of.language = found.language;
	else of.detectAt = of.length + DETECT_AGAIN;
}

/** Hands the engine every full chunk of sound, all of it once finished, and says the words it answers. */
function hear(of) {
	const chunk = Math.round((RATE * engine.tinyasr_chunk_ms(model.pointer)) / 1000);
	let from = 0;
	while (of.length - from >= chunk || (of.finished && from < of.length)) {
		const pcm = of.sound.subarray(from, Math.min(from + chunk, of.length));
		from += pcm.length;
		tell(
			of,
			withFloats(pcm, (pointer) => engine.tinyasr_session_push(of.session, pointer, pcm.length)),
		);
	}
	if (from > 0) forget(of, from);
	if (of.finished) tell(of, engine.tinyasr_session_finish(of.session));
}

/** Says the words in the engine's answer at `pointer`. */
function tell(of, pointer) {
	if (!pointer) return;
	for (const event of JSON.parse(textAt(pointer))) {
		if (event.type === "commit") say(of, { kind: "words", text: joined(event.words) });
		else if (event.type === "partial") say(of, { kind: "draft", text: joined([...event.open, ...event.tail]) });
	}
}

function joined(words) {
	return words.map(({ text, join }, at) => (at === 0 || join ? text : ` ${text}`)).join("");
}

// The engine and its models, each loaded once.

let engine;
let starting;
let detector;
let detecting;
/** The speech model in the engine; there is room for one. */
let model;
let modelLoads = Promise.resolve();
/** The model file the engine reads from while it loads. */
let reading;
/** The file with the model that finds speech, which the detector and every speech model need. */
let speechFinder;

function startEngine() {
	starting ??= instantiate().catch((error) => {
		starting = undefined;
		throw error;
	});
	return starting;
}

async function instantiate() {
	const url = WebAssembly.validate(RELAXED_PROBE) ? setup.relaxed : setup.standard;
	const [code, finder] = await Promise.all([fetched(url), modelFile("silero_vad.onnx.gz")]);
	const { instance } = await WebAssembly.instantiate(await code.arrayBuffer(), {
		env: {
			now: () => performance.now() / 1000,
			read_asr: (offset, target, length) => {
				const from = offset >>> 0;
				const size = length >>> 0;
				if (reading === undefined || from + size > reading.length) return 0;
				memory().set(reading.subarray(from, from + size), target >>> 0);
				return 1;
			},
		},
	});
	speechFinder = finder;
	engine = instance.exports;
}

function loadDetector(of) {
	detecting ??= startDetector(of).catch((error) => {
		detecting = undefined;
		throw error;
	});
	return detecting;
}

async function startDetector(of) {
	const [file] = await Promise.all([modelFile("tinylid.bin.gz", of), startEngine()]);
	const pointer = withBytes(file, (at) => engine.tinylid_load(at, file.length));
	if (!pointer) throw new Error("the language detector didn't load");
	if (withBytes(speechFinder, (at) => engine.tinylid_set_vad(pointer, at, speechFinder.length)) !== 0)
		throw new Error("the language detector didn't take the speech finder");
	const known = Array.from({ length: engine.tinylid_num_languages(pointer) }, (_, at) =>
		textAt(engine.tinylid_language(pointer, at)),
	);
	detector = { pointer, candidates: known.filter((language) => language in setup.models).join(",") };
}

/** Which of `languages` (none: of all) is spoken in `pcm` and how sure that is; none without speech. */
function detectedLanguage(pcm, languages) {
	return withFloats(pcm, (sound) =>
		withText(languages.join(",") || detector.candidates, (candidates) =>
			withRoom(32, (language) =>
				withRoom(4, (sure) => {
					const found = engine.tinylid_detect(detector.pointer, sound, pcm.length, candidates, language, 32, sure);
					if (found !== 1) return undefined;
					return {
						language: textAt(language).split("-", 1)[0],
						sure: new Float32Array(engine.memory.buffer, sure, 1)[0],
					};
				}),
			),
		),
	);
}

/** Loads the model that hears the language of `of`, after the loads asked for before it. */
function loadModel(of) {
	const load = modelLoads.then(async () => {
		const name = setup.models[of.language];
		if (of !== run || model?.name === name) return;
		const [file] = await Promise.all([modelFile(`${name}.tzf.gz`, of), startEngine()]);
		if (model !== undefined) engine.tinyasr_free(model.pointer);
		model = undefined;
		reading = file;
		try {
			const pointer = withBytes(speechFinder, (finder) =>
				orWhy((why, size) => engine.tinyasr_load_stream(file.length, finder, speechFinder.length, why, size)),
			);
			model = { name, pointer };
		} finally {
			reading = undefined;
		}
	});
	modelLoads = load.catch(() => {});
	return load;
}

function openSession(language) {
	// Beam 0: the engine's own default.
	return withText(language, (code) =>
		orWhy((why, size) => engine.tinyasr_session_new(model.pointer, code, engine.tinyasr_clock(), 0, 0, why, size)),
	);
}

// Files.

async function fetched(url) {
	let response;
	try {
		response = await fetch(url);
	} catch (cause) {
		throw new DownloadError(url, { cause });
	}
	if (!response.ok) throw new DownloadError(`${url}: ${response.status}`);
	return response;
}

/** The unpacked model file `name`, from the browser's cache or downloaded, its progress told to `of`. */
async function modelFile(name, of) {
	const url = `${MODELS}${name}`;
	const cache = await openCache();
	const kept = await cache?.match(url);
	if (kept !== undefined) {
		try {
			return await unpacked(await kept.arrayBuffer());
		} catch {
			await cache.delete(url);
		}
	}
	const packed = await downloaded(url, of);
	const file = await unpacked(packed);
	// A full disk only means another download next time.
	await cache?.put(url, new Response(packed)).catch(() => {});
	return file;
}

/** The models' cache, those of other versions removed; none where the browser keeps nothing. */
async function openCache() {
	try {
		for (const name of await caches.keys()) if (name.startsWith(CACHES) && name !== CACHE) await caches.delete(name);
		return await caches.open(CACHE);
	} catch {
		return undefined;
	}
}

async function downloaded(url, of) {
	const response = await fetched(url);
	const total = Number(response.headers.get("content-length") ?? 0);
	const pieces = [];
	let got = 0;
	let told = 0;
	try {
		for (const reader = response.body.getReader(); ; ) {
			const { done, value } = await reader.read();
			if (done) break;
			pieces.push(value);
			got += value.length;
			if (of !== undefined && total > 0 && performance.now() - told > 200) {
				told = performance.now();
				say(of, { kind: "downloading", got, total });
			}
		}
	} catch (cause) {
		throw new DownloadError(url, { cause });
	}
	return new Blob(pieces).arrayBuffer();
}

async function unpacked(bytes) {
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

// The engine's memory. It moves when it grows, so views on it are made anew at each use.

function memory() {
	return new Uint8Array(engine.memory.buffer);
}

function textAt(pointer) {
	const bytes = memory();
	return decoder.decode(bytes.subarray(pointer, bytes.indexOf(0, pointer)));
}

/** Runs `use` with `size` bytes of the engine's memory. */
function withRoom(size, use) {
	const pointer = engine.tinyasr_alloc(size);
	try {
		return use(pointer);
	} finally {
		engine.tinyasr_dealloc(pointer, size);
	}
}

function withBytes(bytes, use) {
	return withRoom(bytes.length, (pointer) => {
		memory().set(bytes, pointer);
		return use(pointer);
	});
}

function withFloats(floats, use) {
	return withBytes(new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength), use);
}

function withText(text, use) {
	return withBytes(encoder.encode(`${text}\0`), use);
}

/** The pointer `make` answers; none throws the reason the engine wrote. */
function orWhy(make) {
	return withRoom(512, (why) => {
		memory()[why] = 0;
		const pointer = make(why, 512);
		if (!pointer) throw new Error(textAt(why) || "the engine gave no reason");
		return pointer;
	});
}
