// The plugin's texts people read: its button, what it says while it listens, and its setting.

import { tinyasrPlugin } from "./plugin.ts";

export const messages = tinyasrPlugin.messages({
	en: {
		dictate: "Voice input",
		send: "Send",
		stop: "Stop voice input",
		starting: "Starting…",
		downloading: (got: number, total: number) =>
			`Downloading the speech model, ${got} of ${total} MB. You can already talk.`,
		loadingRest: (got: number, total: number) =>
			`Downloading the speech model, ${got} of ${total} MB. Your words follow after that.`,
		listening: "Listening…",
		finishing: "Writing the rest…",
		nothingHeard: "No speech heard.",
		micInsecure: "The microphone only works on an https page or on localhost.",
		micUnsupported: "This browser doesn't support voice input.",
		micMissing: "No microphone found.",
		micRefused: "The microphone is blocked. Allow it for this page in your browser.",
		micFramed:
			"The microphone is blocked. Allow it in your browser, or open your Pi at its own address instead of inside another page.",
		micFailed: "The microphone couldn't be opened.",
		downloadFailed: "The speech model couldn't be downloaded. Check your connection and try again.",
		engineFailed: "The speech model stopped working. Try again.",
		group: "Voice input (TinyASR)",
		languages: "Spoken languages",
		languagesHint: "Pick the ones you speak. Your first words tell which of them it is.",
		detect: "Detect among all",
		addLanguage: "Add",
		remove: "Remove",
		removeLanguage: (language: string) => `Remove ${language}`,
	},
	de: {
		dictate: "Spracheingabe",
		send: "Senden",
		stop: "Spracheingabe beenden",
		starting: "Startet…",
		downloading: (got: number, total: number) =>
			`Sprachmodell wird geladen, ${got} von ${total} MB. Du kannst schon sprechen.`,
		loadingRest: (got: number, total: number) =>
			`Sprachmodell wird geladen, ${got} von ${total} MB. Danach kommen deine Worte.`,
		listening: "Hört zu…",
		finishing: "Schreibt den Rest…",
		nothingHeard: "Keine Sprache erkannt.",
		micInsecure: "Das Mikrofon funktioniert nur auf einer https-Seite oder auf localhost.",
		micUnsupported: "Dieser Browser unterstützt keine Spracheingabe.",
		micMissing: "Kein Mikrofon gefunden.",
		micRefused: "Das Mikrofon ist gesperrt. Erlaube es für diese Seite in deinem Browser.",
		micFramed:
			"Das Mikrofon ist gesperrt. Erlaube es im Browser, oder öffne dein Pi unter seiner eigenen Adresse statt in einer anderen Seite.",
		micFailed: "Das Mikrofon konnte nicht geöffnet werden.",
		downloadFailed:
			"Das Sprachmodell konnte nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
		engineFailed: "Das Sprachmodell ist ausgefallen. Versuche es noch einmal.",
		group: "Spracheingabe (TinyASR)",
		languages: "Gesprochene Sprachen",
		languagesHint: "Wähle die, die du sprichst. Deine ersten Worte zeigen, welche davon es ist.",
		detect: "Unter allen erkennen",
		addLanguage: "Hinzufügen",
		remove: "Entfernen",
		removeLanguage: (language: string) => `${language} entfernen`,
	},
});
