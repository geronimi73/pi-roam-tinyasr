// The page facet: the microphone button beside Send in every composer, and its language in the person's preferences.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Dictate } from "./dictate.tsx";
import { LanguagePicker } from "./language-picker.tsx";
import { SpokenLanguage } from "./languages.ts";
import { messages } from "./messages.ts";
import { tinyasrPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: tinyasrPlugin.id("dictate"), component: Dictate });
	preferenceView(self, {
		preference: SpokenLanguage,
		title: messages.message("language"),
		group: messages.message("group"),
		description: messages.message("languageHint"),
		component: LanguagePicker,
	});
	self.contribute(Translations, messages.translations);
});
