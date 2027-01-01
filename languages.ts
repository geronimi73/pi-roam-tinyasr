// The languages people can dictate in, the model that hears each, and the ones a person picked.

import { arr, str } from "@earendil-works/pi-roam/v1";
import { tinyasrPlugin } from "./plugin.ts";

/** The models on Hugging Face, each with the languages it hears. */
const LANGUAGES_OF: Readonly<Record<string, readonly string[]>> = {
	"en-ru-uk": ["en", "ru", "uk"],
	"en-es-it-pt": ["es", "it", "pt"],
	"fr-de": ["fr", "de"],
	"nl-sv-no-da-is-af": ["nl", "sv", "no", "da", "is", "af"],
	"pl-cs-sk": ["pl", "cs", "sk"],
	"bg-sr-hr-bs-sl-mk": ["bg", "sr", "hr", "bs", "sl", "mk"],
	"ro-sq": ["ro", "sq"],
	"hu-fi-et": ["hu", "fi", "et"],
	"lt-lv": ["lt", "lv"],
	el: ["el"],
	be: ["be"],
	"tr-az": ["tr", "az"],
	"ka-hy": ["ka", "hy"],
	"kk-ky": ["kk", "ky"],
	"tt-ba": ["tt", "ba"],
	uz: ["uz"],
	tg: ["tg"],
	tk: ["tk"],
	ar: ["ar"],
	he: ["he"],
	fa: ["fa"],
	ku: ["ku-Sorani", "ku-Kurmanji"],
	"hi-mr-ur": ["hi", "mr", "ur"],
	"gu-bn-pa-si-or-as": ["gu", "pa", "si", "or", "as"],
	bn: ["bn"],
	"ta-te-kn-ml": ["ta", "te", "kn", "ml"],
	zh: ["zh"],
	yue: ["yue"],
	ja: ["ja"],
	ko: ["ko"],
	vi: ["vi"],
	"th-lo": ["th", "lo"],
	"id-ms": ["id", "ms"],
	my: ["my"],
	"en-km": ["km"],
	mn: ["mn"],
	am: ["am"],
};

/** The model that hears each language, by language code. */
export const MODEL_OF: Readonly<Record<string, string>> = Object.fromEntries(
	Object.entries(LANGUAGES_OF).flatMap(([model, languages]) => languages.map((language) => [language, model])),
);

/** The languages a person dictates in: the first words tell which of them is spoken; none: which of all. */
export const SpokenLanguages = tinyasrPlugin.preference<string[]>("language", {
	version: 3,
	schema: arr(str({ max: 20 }), { max: 100 }),
	default: [],
	migrate: (old, from) => withKurdishForms(from === 1 ? (typeof old === "string" ? [old] : []) : (old as string[])),
});

/** Kurdish picked before it had two forms becomes both, so the first words tell which one is spoken. */
function withKurdishForms(languages: readonly string[]): string[] {
	return [
		...new Set(languages.flatMap((language) => (language === "ku" ? ["ku-Sorani", "ku-Kurmanji"] : [language]))),
	];
}
