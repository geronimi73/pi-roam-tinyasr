# Voice input (TinyASR) for pi roam

Adds a microphone button to your pi roam. Press it, talk, and hopefully the right words land in your message. 

<img width="495" height="368" alt="shapes at 26-12-27 19 53 26" src="https://github.com/user-attachments/assets/7eae52fe-259e-4255-a099-3b51be1c914c" />

Transcription happens in your browser with [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR). Model weights are pulled once for each language, nothing else crosses the wire. Audio stays on your device. In my case that's a shitty iphone 13 mini.

The first time is slow. Your browser loads a tiny tiny first model to detect the voice, and then downloads the weights of another tiny second model, from Hugging Face, about 40 MB per language group, and keeps both.

## Speed

Words show up while you talk, and the last ones land less than half a second after you stop (on an Apple M3 in Chrome). 

## Supported Languages

73 languages: Afrikaans, Albanian, Amharic, Arabic, Armenian, Assamese, Azerbaijani, Bashkir, Belarusian, Bengali, Bosnian, Bulgarian, Burmese, Cantonese, Chinese, Croatian, Czech, Danish, Dutch, English, Estonian, Finnish, French, Georgian, German, Greek, Gujarati, Hebrew, Hindi, Hungarian, Icelandic, Indonesian, Italian, Japanese, Kannada, Kazakh, Khmer, Korean, Kurdish (Sorani and Kurmanji), Kyrgyz, Lao, Latvian, Lithuanian, Macedonian, Malay, Malayalam, Marathi, Mongolian, Norwegian, Odia, Persian, Polish, Portuguese, Punjabi, Romanian, Russian, Serbian, Sinhala, Slovak, Slovenian, Spanish, Swedish, Tajik, Tamil, Tatar, Telugu, Thai, Turkish, Turkmen, Ukrainian, Urdu, Uzbek and Vietnamese.

## Your language

The language is detected from your first words, among all 73. 

If it guesses wrong or annoys you in any other way, then pick the languages you speak:

1. Click your name in the corner of pi roam (on a phone: burger icon on top right)
2. Open "Preferences".
3. Under "Voice input (TinyASR)", add them to "Spoken languages".

With one language nothing is detected. With several, the first words only tell which of those it is.

It's a personal setting, everyone on the same pi roam picks their own.

## Install

```sh
pi-roam plugin install git:github.com/geronimi73/pi-roam-tinyasr
```

## License

This plugin is licensed under the [GNU General Public License v3.0 or later](LICENSE), like [tinyasr](https://github.com/dkaraush/tinyasr), the speech recognition engine it ships in a modified version. The engine's source, our changes to it and the credits for the models are in [`engine`](engine/README.md).

The models are GPL-3.0-or-later too. From their license notes:

- The models were trained primarily on [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) (ESPnet, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), a corpus of Creative Commons-licensed YouTube audio. See the dataset card for per-source attribution.
- Voice activity detection uses [Silero VAD](https://github.com/snakers4/silero-vad) (MIT).
- The Uzbek model was trained in collaboration with [kotib.ai](https://kotib.ai/), which contributed to dataset collection and benchmarking.

If you distribute an app with this engine or its models, its authors ask you to release your app's source code too.
