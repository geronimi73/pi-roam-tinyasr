// The plugin on the server: keeps each person's languages, serves the scripts that run beside the page, and lets the
// page run the engine and fetch its models.

import { readFile } from "node:fs/promises";
import { pluginFile } from "@earendil-works/chord/plugins";
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Http, type HttpResponse } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { SpokenLanguages } from "./languages.ts";
import { tinyasrPlugin } from "./plugin.ts";
import { SCRIPTS } from "./scripts.ts";

/** What the page may do for dictation: compile WebAssembly, and download from Hugging Face and its file servers. */
const PAGE_CSP: Readonly<Record<string, readonly string[]>> = {
	"script-src": ["'wasm-unsafe-eval'"],
	"connect-src": ["https://huggingface.co", "https://*.huggingface.co", "https://*.hf.co"],
};

export default defineFacet((host, self) => {
	self.contribute(Preferences, [SpokenLanguages]);
	const routes = Object.fromEntries(
		// Public: the browser asks for them without the sign-in, and they hold nothing private.
		Object.entries(SCRIPTS).map(([file, path]) => [
			`GET ${path}`,
			{ public: true as const, handler: () => script(pluginFile(file)) },
		]),
	);
	contribute(host, tinyasrPlugin.id("page"), (page) =>
		page.contribute(Http, { routes, scripts: Object.values(SCRIPTS), csp: PAGE_CSP }),
	);
});

/** The script at `path`, checked for a newer one at every load. */
async function script(path: string): Promise<HttpResponse> {
	const bytes = await readFile(path);
	return {
		kind: "bytes",
		mime: "text/javascript; charset=utf-8",
		size: bytes.length,
		read: async (offset, length) => bytes.subarray(offset, offset + length),
		headers: { "Cache-Control": "no-cache" },
	};
}
