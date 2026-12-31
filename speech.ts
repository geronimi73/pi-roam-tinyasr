// The page's side of the speech worker: starts it at the first dictation, and passes sound in and words out.

import standard from "./engine/tinyasr.wasm?url";
import relaxed from "./engine/tinyasr-relaxed.wasm?url";
import { MODEL_OF } from "./languages.ts";
import { SCRIPTS } from "./scripts.ts";

/** What the worker says about a dictation. */
export type SpeechEvent =
	/** A download under way, in bytes. */
	| { readonly kind: "downloading"; readonly got: number; readonly total: number }
	/** The model is there: what is said is heard. */
	| { readonly kind: "listening" }
	/** Words that no longer change. */
	| { readonly kind: "words"; readonly text: string }
	/** The words after those, still changing; each replaces the last. */
	| { readonly kind: "draft"; readonly text: string }
	| { readonly kind: "done" }
	| { readonly kind: "failed"; readonly problem: "downloadFailed" | "engineFailed" };

/** One dictation: `push` its sound, then `finish` for the last words or `cancel` for none. */
export type Speech = {
	readonly push: (pcm: Float32Array) => void;
	readonly finish: () => void;
	readonly cancel: () => void;
};

/** How long the worker keeps the model in memory after a dictation. */
const IDLE_MS = 5 * 60_000;

let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let last = 0;

/** Starts a dictation in one of `languages` (none: of all); a newer one ends the one before. */
export function startSpeech(languages: readonly string[], report: (event: SpeechEvent) => void): Speech {
	clearTimeout(idle);
	worker ??= startWorker();
	const running = worker;
	const id = ++last;
	const stop = new AbortController();
	const end = () => {
		stop.abort();
		if (id === last && worker === running) idle = setTimeout(endWorker, IDLE_MS);
	};
	running.addEventListener(
		"message",
		({ data }: MessageEvent<{ readonly id: number; readonly event: SpeechEvent }>) => {
			if (data.id !== id) return;
			if (data.event.kind === "done" || data.event.kind === "failed") end();
			report(data.event);
		},
		{ signal: stop.signal },
	);
	running.addEventListener(
		"error",
		() => {
			stop.abort();
			if (worker === running) endWorker();
			report({ kind: "failed", problem: "engineFailed" });
		},
		{ signal: stop.signal },
	);
	running.postMessage({ kind: "start", id, languages: languages.filter((language) => language in MODEL_OF) });
	return {
		push: (pcm) => running.postMessage({ kind: "push", id, pcm }, [pcm.buffer]),
		finish: () => running.postMessage({ kind: "finish", id }),
		cancel: () => {
			if (stop.signal.aborted) return;
			running.postMessage({ kind: "cancel", id });
			end();
		},
	};
}

function startWorker(): Worker {
	const started = new Worker(SCRIPTS["speech.worker.js"]);
	started.postMessage({ kind: "setup", standard, relaxed, models: MODEL_OF });
	return started;
}

function endWorker(): void {
	clearTimeout(idle);
	worker?.terminate();
	worker = undefined;
}
