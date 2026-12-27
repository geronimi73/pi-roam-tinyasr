# TinyASR dictation for pi roam

Adds a microphone button to your pi roam. Press it, talk, and hopefully the right words land in your message. 

Transcription happens in your browser with [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR). Model weights are pulled once for each language, nothing else crosses the wire. Audio stays on your device. In my case that's a shitty iphone 13 mini.

The first time is slow. Your browser loads a tiny tiny first model to detect the voicem, and then downloads the weights of another tiny second model, from Hugging Face, about 40 MB per language group, and keeps both. If it guesses wrong, set it in your own settings, under "Preferences", "Dictation".

## Install

```sh
pi-roam plugin install git:github.com/geronimi73/pi-roam-tinyasr
```

## License

GPL-3.0-or-later, like [tinyasr](https://github.com/dkaraush/tinyasr), whose engine (ASI-optimized) it ships. The engine's source, our changes to it and the credits for the models are in [`engine`](engine/README.md).
