// The microphone as the engine wants it: mono, 16 kHz, in small pieces.

import { SCRIPTS } from "./scripts.ts";

/** Why the microphone can't be used, as a key of the plugin's messages. */
export type MicrophoneProblem =
	| "micInsecure"
	| "micUnsupported"
	| "micMissing"
	| "micRefused"
	| "micFramed"
	| "micFailed";

/** A microphone that couldn't be opened, and why. */
export class MicrophoneError extends Error {
	readonly problem: MicrophoneProblem;
	constructor(problem: MicrophoneProblem, cause?: unknown) {
		super(problem, { cause });
		this.problem = problem;
	}
}

/** An open microphone; `close` hands out the last piece before it settles. */
export type Microphone = { readonly close: () => Promise<void> };

/** Opens the microphone and gives `heard` its sound; `ended` is called when the system takes it away. */
export async function openMicrophone(heard: (pcm: Float32Array) => void, ended: () => void): Promise<Microphone> {
	if (!window.isSecureContext) throw new MicrophoneError("micInsecure");
	if (navigator.mediaDevices === undefined || typeof AudioWorkletNode === "undefined")
		throw new MicrophoneError("micUnsupported");
	// Made before the first wait: iOS only starts sound during the press.
	const audio = new AudioContext();
	let stream: MediaStream | undefined;
	try {
		stream = await navigator.mediaDevices.getUserMedia({
			audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
		});
		await audio.audioWorklet.addModule(SCRIPTS["microphone.worklet.js"]);
		await audio.resume();
		const node = new AudioWorkletNode(audio, "tinyasr-microphone");
		const flushed = Promise.withResolvers<void>();
		node.port.onmessage = ({ data }: MessageEvent<Float32Array | "flushed">) => {
			if (data === "flushed") flushed.resolve();
			else heard(data);
		};
		audio.createMediaStreamSource(stream).connect(node);
		// The node is silent; connected, it keeps running.
		node.connect(audio.destination);
		const tracks = stream.getTracks();
		for (const track of tracks) track.addEventListener("ended", ended);
		return {
			close: async () => {
				node.port.postMessage("flush");
				// A paused audio context answers nothing.
				await Promise.race([flushed.promise, new Promise((resolve) => setTimeout(resolve, 300))]);
				release(audio, stream);
			},
		};
	} catch (error) {
		release(audio, stream);
		throw new MicrophoneError(problemOf(error), error);
	}
}

function release(audio: AudioContext, stream: MediaStream | undefined): void {
	for (const track of stream?.getTracks() ?? []) track.stop();
	audio.close().catch(() => {});
}

/** What the browser's refusal means to the person. */
function problemOf(error: unknown): MicrophoneProblem {
	if (!(error instanceof DOMException)) return "micFailed";
	if (error.name === "NotAllowedError") return window.parent === window ? "micRefused" : "micFramed";
	return error.name === "NotFoundError" ? "micMissing" : "micFailed";
}
