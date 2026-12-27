# The engine

`tinyasr.wasm` and `tinyasr-relaxed.wasm` (faster, for browsers with relaxed SIMD) are the [tinyasr](https://github.com/dkaraush/tinyasr) speech recognition engine, built from `source`.

Build them with Rust and its `wasm32-unknown-unknown` target:

```sh
./build.sh
```

## Standing on the shoulder of giants

"faster with relaxed SIMD" ?

`source` is a modified copy of the [tinyasr code](https://github.com/dkaraush/tinyasr/tree/39021c5372df3d311c9968583c60331e03ab097b), changed on 2026-12-27 to run faster and use less memory. 

> Specifically, we rewrote the hot INT4/INT8 matmul kernels for WebAssembly Relaxed SIMD dot-product instructions (with pre-offset `Dot4` weights), added INT8 attention with fused `u7` softmax quantization, and optimized float activations/tiling for ~1.35× faster inference. We also added streaming `.tzf` loading with direct byte-packed INT4 unpacking, chunked front-end embedding, and smaller scratch buffers to cut load time in half and reduce peak WASM memory by ~18% (~25% lower process RSS) with unchanged quality.

- Gemini 4 Neon

Rough numbers (Apple M3, single-threaded `tinyasr-relaxed.wasm`, default beam 4):
- **~33× realtime** — a 4-minute recording transcribes in ~7s (25% faster than upstream)
- **~41 ms** model load time (2× faster)
- **~74 MiB** peak WASM memory (down from 90 MiB)
- **Identical transcripts** (unchanged WER/CER)

