# Fremde Bibliotheken für die natürliche Stimme

Unverändert übernommen, nur für `js/tts-worker.js`:

| Ordner | Herkunft | Lizenz |
|---|---|---|
| `ort/` | [onnxruntime-web](https://www.npmjs.com/package/onnxruntime-web) 1.31.1 (`dist/ort.wasm.min.mjs`, `ort-wasm-simd-threaded.*`) | MIT, © Microsoft |
| `piper/piper_phonemize.wasm`, `.data` | [@diffusionstudio/piper-wasm](https://www.npmjs.com/package/@diffusionstudio/piper-wasm) 1.0.0, WebAssembly-Build von [piper-phonemize](https://github.com/rhasspy/piper-phonemize) mit den Daten von [espeak-ng](https://github.com/espeak-ng/espeak-ng) | piper-phonemize: MIT; espeak-ng (in der .wasm/.data enthalten): GPL-3.0, Quellcode unter dem Link |
| `piper/piper_phonemize.mjs` | ES-Modul-Lader aus [@mintplex-labs/piper-tts-web](https://www.npmjs.com/package/@mintplex-labs/piper-tts-web) 1.0.5 (`dist/piper-*.js`) | MIT |

Die Stimm-Modelle selbst werden zur Laufzeit von [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) geladen
(Lizenzen je Stimme dort in der `MODEL_CARD`).
