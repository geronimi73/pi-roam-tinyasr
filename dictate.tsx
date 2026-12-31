// The microphone button beside Send. While on, it writes what the person says at the caret, sentence by sentence, and
// shows the words still changing in a line above the composer.

import { IconButton } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./dictate.module.css";
import { useHeldSend } from "./hold-send.ts";
import { SpokenLanguages } from "./languages.ts";
import { messages } from "./messages.ts";
import { type Microphone, MicrophoneError, type MicrophoneProblem, openMicrophone } from "./microphone.ts";
import { type Speech, type SpeechEvent, startSpeech } from "./speech.ts";

/** What dictation is doing. */
type Stage =
	| { readonly kind: "off" }
	| { readonly kind: "starting" }
	| Extract<SpeechEvent, { readonly kind: "downloading" }>
	| { readonly kind: "listening"; readonly draft: string }
	| { readonly kind: "finishing" }
	/** Stopped while the model still downloads: the words follow once it is there. */
	| { readonly kind: "loadingRest"; readonly got: number; readonly total: number }
	| { readonly kind: "ended"; readonly why: Ending };

/** Why a dictation left no words, as a key of the plugin's messages. */
type Ending = MicrophoneProblem | Extract<SpeechEvent, { readonly kind: "failed" }>["problem"] | "nothingHeard";

const OFF: Stage = { kind: "off" };

/** How long the reason stays. */
const ENDED_MS = 8_000;

/** Turns dictation on and off. */
export function Dictate({ insert, focus }: ComposerButtonProps) {
	const [languages] = usePreference(SpokenLanguages);
	const { t } = useMessages(messages);
	const button = useRef<HTMLButtonElement>(null);
	const write = (text: string) => {
		insert(text);
		keepCaret(button.current, focus);
	};
	const { stage, start, stop, onOver } = useDictation(languages, write);
	const release = useHeldSend(button, isRunning(stage), stop);
	useLayoutEffect(() => {
		onOver.current = release;
	});
	const on = stage.kind === "starting" || stage.kind === "downloading" || stage.kind === "listening";
	const words = () => {
		switch (stage.kind) {
			case "off":
				return undefined;
			case "downloading":
			case "loadingRest":
				return t(stage.kind, megabytes(stage.got), megabytes(stage.total));
			case "listening":
				return stage.draft === "" ? t("listening") : stage.draft;
			case "ended":
				return t(stage.why);
			default:
				return t(stage.kind);
		}
	};
	const line = words();
	return (
		<>
			<IconButton
				aria-label={t(on ? "stop" : "dictate")}
				aria-pressed={on}
				className={styles.microphone}
				disabled={stage.kind === "finishing" || stage.kind === "loadingRest"}
				hierarchy="tertiary"
				onClick={on ? stop : start}
				ref={button}
				semantic={on ? "negative" : "neutral"}
			>
				{on ? <StopIcon /> : <MicrophoneIcon />}
			</IconButton>
			{line === undefined ? null : <Line button={button} text={line} />}
		</>
	);
}

/** Whether words may still come. */
function isRunning({ kind }: Stage): boolean {
	return kind === "downloading" || kind === "listening" || kind === "finishing" || kind === "loadingRest";
}

/** One dictation at a time in this composer, ended when the composer goes; `onOver` is called once it is over. */
function useDictation(languages: readonly string[], write: (text: string) => void) {
	const [stage, setStage] = useState<Stage>(OFF);
	const running = useRef<Dictation>(undefined);
	const latest = useRef(write);
	const onOver = useRef<(over: { readonly send: boolean }) => void>(undefined);
	useLayoutEffect(() => {
		latest.current = write;
	}, [write]);
	useEffect(
		() => () => {
			// A composer that goes sends nothing.
			onOver.current = undefined;
			running.current?.cancel();
		},
		[],
	);
	useEffect(() => {
		if (stage.kind !== "ended") return;
		const timer = setTimeout(() => setStage(OFF), ENDED_MS);
		return () => clearTimeout(timer);
	}, [stage]);
	const start = useCallback(() => {
		const show = (next: Stage) => {
			setStage(next);
			// After a failure the message stays, with the reason above it.
			if (next.kind === "off" || next.kind === "ended")
				onOver.current?.({ send: next.kind === "off" || next.why === "nothingHeard" });
		};
		running.current = dictate(languages, show, (text) => latest.current(text));
	}, [languages]);
	const stop = useCallback(() => running.current?.stop(), []);
	return { stage, start, stop, onOver };
}

/** Keeps the caret behind the words just written, also while the person is elsewhere; never moves the focus. */
function keepCaret(button: HTMLElement | null, focus: () => void): void {
	const field = button?.closest("[data-composer-field]")?.querySelector("[data-message]");
	if (field == null) return;
	const selection = document.getSelection();
	if (document.activeElement === field) focus();
	// A selection left in a field without the focus jumps to its start with the next words.
	else if (selection !== null && field.contains(selection.anchorNode)) selection.removeAllRanges();
}

/** A dictation: `stop` writes the last words, `cancel` drops them. */
type Dictation = { readonly stop: () => void; readonly cancel: () => void };

/** Opens the microphone and writes what is said with `write`. */
function dictate(languages: readonly string[], show: (stage: Stage) => void, write: (text: string) => void): Dictation {
	let state: "opening" | "on" | "ending" | "over" = "opening";
	let microphone: Microphone | undefined;
	let speech: Speech | undefined;
	let wrote = false;
	const over = (stage: Stage) => {
		if (state === "over") return;
		state = "over";
		void microphone?.close();
		speech?.cancel();
		show(stage);
	};
	const heard = (event: SpeechEvent) => {
		switch (event.kind) {
			case "words":
				if (event.text !== "") {
					wrote = true;
					write(event.text);
				}
				break;
			case "done":
				over(wrote ? OFF : { kind: "ended", why: "nothingHeard" });
				break;
			case "failed":
				over({ kind: "ended", why: event.problem });
				break;
			default:
				if (state === "ending") {
					// Once stopped, the line says that the rest is being written.
					show(event.kind === "downloading" ? { ...event, kind: "loadingRest" } : { kind: "finishing" });
				} else if (state !== "on") break;
				else if (event.kind === "downloading") show(event);
				else show({ kind: "listening", draft: event.kind === "draft" ? event.text : "" });
		}
	};
	const stop = () => {
		if (state === "opening") over(OFF);
		if (state !== "on") return;
		state = "ending";
		show({ kind: "finishing" });
		void microphone?.close().then(() => speech?.finish());
	};
	const open = async () => {
		try {
			const opened = await openMicrophone((pcm) => speech?.push(pcm), stop);
			if (state !== "opening") {
				void opened.close();
				return;
			}
			microphone = opened;
			state = "on";
			speech = startSpeech(languages, heard);
		} catch (error) {
			over({ kind: "ended", why: error instanceof MicrophoneError ? error.problem : "engineFailed" });
		}
	};
	show({ kind: "starting" });
	void open();
	return { stop, cancel: () => over(OFF) };
}

/** The room between the line and the composer. */
const GAP = 8;

/** The line above the composer `button` is in. */
function Line({ button, text }: { readonly button: RefObject<HTMLElement | null>; readonly text: string }) {
	const line = useRef<HTMLOutputElement>(null);
	// Placed at every change of its text: the composer grows with the words written.
	useLayoutEffect(() => {
		const place = () => {
			const composer = button.current?.closest("[data-composer-field]") ?? button.current?.closest("form");
			const edges = (composer ?? button.current)?.getBoundingClientRect();
			if (line.current === null || edges === undefined) return;
			line.current.style.left = `${edges.left}px`;
			line.current.style.maxWidth = `${edges.width}px`;
			line.current.style.top = `${edges.top - GAP - line.current.offsetHeight}px`;
		};
		place();
		window.addEventListener("resize", place);
		return () => window.removeEventListener("resize", place);
	});
	return createPortal(
		<output className={styles.line} data-dictation="" ref={line}>
			{text}
		</output>,
		document.body,
	);
}

function megabytes(bytes: number): number {
	return Math.round(bytes / 1_000_000);
}

// Google's Material Symbols "mic" and "stop" (Apache-2.0), as Pi Roam's own icons are.

function MicrophoneIcon() {
	return (
		<Icon path="M480-384q-50 0-85-35t-35-85v-240q0-50 35-85t85-35q50 0 85 35t35 85v240q0 50-35 85t-85 35Zm0-240Zm-36 480v-99q-98.8-13.1-163.4-87.05Q216-404 216-504h72q0 79.68 56.23 135.84 56.22 56.16 136 56.16Q560-312 616-368.16q56-56.16 56-135.84h72q0 100-64.6 173.95Q614.8-256.1 516-243v99h-72Zm36-312q20.4 0 34.2-13.8Q528-483.6 528-504v-240q0-20.4-13.8-34.2Q500.4-792 480-792q-20.4 0-34.2 13.8Q432-764.4 432-744v240q0 20.4 13.8 34.2Q459.6-456 480-456Z" />
	);
}

function StopIcon() {
	return <Icon path="M336-624v288-288Zm-72 360v-432h432v432H264Zm72-72h288v-288H336v288Z" />;
}

function Icon({ path }: { readonly path: string }) {
	return (
		<svg aria-hidden="true" fill="currentColor" height={20} viewBox="0 -960 960 960" width={20}>
			<path d={path} />
		</svg>
	);
}
