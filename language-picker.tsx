// The rows of the person's preferences that pick the languages they dictate in.

import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useMemo } from "react";
import { MODEL_OF, SpokenLanguages } from "./languages.ts";
import { messages } from "./messages.ts";

/** Adds a spoken language or removes one, saved at once. */
export function LanguagesPicker(named: PreferenceControlProps) {
	const [picked, set] = usePreference(SpokenLanguages);
	const { t } = useMessages(messages);
	const removal = useAction();
	const languages = useMemo(namedLanguages, []);
	return (
		<>
			<PreferenceChoice
				onPick={(added, ctx) => set([...picked, added], ctx)}
				options={languages.filter(({ value }) => !picked.includes(value))}
				placeholder={t(picked.length === 0 ? "detect" : "addLanguage")}
				value={null}
				{...named}
			/>
			{languages
				.filter(({ value }) => picked.includes(value))
				.map(({ value, label }) => (
					<ValueRow
						control={
							<Button
								aria-label={t("removeLanguage", label)}
								density="compact"
								hierarchy="tertiary"
								onClick={() =>
									void removal.run((ctx) =>
										set(
											picked.filter((language) => language !== value),
											ctx,
										),
									)
								}
							>
								{t("remove")}
							</Button>
						}
						key={value}
						label={label}
					/>
				))}
			{removal.error === undefined ? null : (
				<li>
					<ErrorLine text={removal.error} />
				</li>
			)}
		</>
	);
}

/** Every language by its name in the browser's language, a form after it ("Kurdish (Sorani)"), sorted. */
function namedLanguages(): { readonly value: string; readonly label: string }[] {
	const names = new Intl.DisplayNames(navigator.languages, { type: "language" });
	return Object.keys(MODEL_OF)
		.map((value) => {
			const [language, form] = value.split("-");
			const name = names.of(language) ?? language;
			return { value, label: form === undefined ? name : `${name} (${form})` };
		})
		.sort((a, b) => a.label.localeCompare(b.label));
}
