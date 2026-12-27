// The two scripts that run beside the page, and the addresses the server gives them.

/** Each script's address, by its file. */
export const SCRIPTS = {
	"speech.worker.js": "/geronimo.tinyasr/speech.worker.js",
	"microphone.worklet.js": "/geronimo.tinyasr/microphone.worklet.js",
} as const;
