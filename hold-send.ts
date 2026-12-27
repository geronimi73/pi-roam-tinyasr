// Send while dictating: held back until the last words are written, then sent with them.

import { Composer } from "@earendil-works/elanor-react";
import { type Command, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { messages } from "./messages.ts";

/** Roam's own Send command, whose key a person may have changed. */
const SEND: Command = { id: "pi.transcript.send", title: messages.message("send"), keys: ["enter"] };

/** How long after a held Send another one goes through at once, without the words still missing. */
const INSIST_MS = 2_000;

/**
 * While `active`, holds back Send in the composer around `button` and calls `held`; answers `release`, which sends the
 * message if one was held, or lets go of it (`send: false`).
 */
export function useHeldSend(
	button: RefObject<HTMLElement | null>,
	active: boolean,
	held: () => void,
): (release: { readonly send: boolean }) => void {
	const actions = Composer.useActions();
	const isSend = useKeyMatch(SEND);
	const since = useRef<number>(undefined);
	const latest = useRef(held);
	useLayoutEffect(() => {
		latest.current = held;
	}, [held]);
	useEffect(() => {
		if (!active) return;
		const hold = (event: Event) => {
			if (since.current !== undefined && performance.now() - since.current > INSIST_MS) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (since.current !== undefined) return;
			since.current = performance.now();
			latest.current();
		};
		const inComposer = (event: Event, part: string) => {
			const composer = button.current?.closest("[data-composer-field]");
			const target = event.target instanceof Element ? event.target.closest(part) : null;
			return target !== null && composer?.contains(target) === true ? target : undefined;
		};
		const click = (event: MouseEvent) => {
			// The press that opened Send's menu sends nothing.
			if (document.querySelector("[data-composer-send-menu]") !== null) return;
			if (inComposer(event, "[data-composer-send]") !== undefined) hold(event);
		};
		const key = (event: KeyboardEvent) => {
			// An input method's keys are its own, and on a touch screen Enter adds a line.
			if (event.isComposing || event.keyCode === 229 || matchMedia("(pointer: coarse)").matches) return;
			const field = inComposer(event, "[data-message]");
			// An open list at the caret takes the key.
			if (field === undefined || field.hasAttribute("data-popup-open")) return;
			if (isSend(event)) hold(event);
		};
		const stop = new AbortController();
		window.addEventListener("click", click, { capture: true, signal: stop.signal });
		window.addEventListener("keydown", key, { capture: true, signal: stop.signal });
		return () => stop.abort();
	}, [active, button, isSend]);
	return ({ send }) => {
		const waiting = since.current !== undefined;
		since.current = undefined;
		if (waiting && send) actions.submit();
	};
}
