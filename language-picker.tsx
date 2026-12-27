// The row of the person's preferences that picks the language they dictate in.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useMemo } from "react";
import { MODEL_OF, SpokenLanguage } from "./languages.ts";
import { messages } from "./messages.ts";

/** The value that stands for "detect". */
const DETECT = "";

/** Picks the spoken language, saved at once. */
export function LanguagePicker(named: PreferenceControlProps) {
	const [language, set] = usePreference(SpokenLanguage);
	const { t } = useMessages(messages);
	const languages = useMemo(namedLanguages, []);
	return (
		<PreferenceChoice
			onPick={(next, ctx) => set(next === DETECT ? null : next, ctx)}
			options={[{ value: DETECT, label: t("detect") }, ...languages]}
			value={language ?? DETECT}
			{...named}
		/>
	);
}

/** Every language by its name in the browser's language, sorted. */
function namedLanguages(): { readonly value: string; readonly label: string }[] {
	const names = new Intl.DisplayNames(navigator.languages, { type: "language" });
	return Object.keys(MODEL_OF)
		.map((value) => ({ value, label: names.of(value) ?? value }))
		.sort((a, b) => a.label.localeCompare(b.label));
}
