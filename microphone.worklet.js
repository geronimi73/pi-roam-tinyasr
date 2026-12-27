// Runs on the browser's audio thread: mixes the microphone to mono, brings it to 16 kHz and posts it in small pieces.

const RATE = 16000;
const PIECE = 2048;

class TinyasrMicrophone extends AudioWorkletProcessor {
	constructor() {
		super();
		this.step = sampleRate / RATE;
		this.at = 0;
		this.piece = new Float32Array(PIECE);
		this.length = 0;
		this.port.onmessage = () => {
			this.post();
			this.port.postMessage("flushed");
		};
	}

	process([input]) {
		const frames = input[0]?.length ?? 0;
		if (frames === 0) return true;
		while (this.at < frames) {
			const from = Math.floor(this.at);
			const to = Math.min(from + 1, frames - 1);
			let sum = 0;
			for (const channel of input) sum += channel[from] + (channel[to] - channel[from]) * (this.at - from);
			this.piece[this.length++] = sum / input.length;
			if (this.length === PIECE) this.post();
			this.at += this.step;
		}
		this.at -= frames;
		return true;
	}

	/** Posts what was heard since the last piece. */
	post() {
		if (this.length === 0) return;
		const pcm = this.piece.slice(0, this.length);
		this.port.postMessage(pcm, [pcm.buffer]);
		this.length = 0;
	}
}

registerProcessor("tinyasr-microphone", TinyasrMicrophone);
