# Where the co-driver's voice comes from

The 33 recordings here were spoken by a voice model on our own machine on Dec 23, 2026, and cut by `tools/sound/make_codriver.py` (its table says which words). No real person was recorded or copied.

| | |
|---|---|
| Model | **Kokoro-82M** v1.0 by hexgrad, in the ONNX form of onnx-community/Kokoro-82M-v1.0-ONNX (`model.onnx`, 325,532,232 bytes) |
| Voice | `af_heart`, one of the model's own voices, the one its author grades best |
| Licence | **Apache License 2.0**, for the weights and the voices: any use, also in a public or a sold game. Read on the model's page (huggingface.co/hexgrad/Kokoro-82M) on Dec 23, 2026 |
| What it learned from | By the same page only audio that may be used: public domain, Apache, MIT, and synthetic speech, with no copied voices. Its page asks for credit for two small sets under CC BY, Koniwa (Japanese) and SIWIS (French); neither is in this English voice |
| Taken from | npm: `kokoro-js` 1.2.1 (the voices, by the model's author) and `kokoro-fp32a-shards`, `kokoro-fp32b-shards`, `kokoro-fp32c-shards` 1.0.0 (the weights in pieces, Apache-2.0) |

Looked at and not used: Chatterbox (MIT), because the voice its demo speaks with is named after a character of a game that belongs to someone else.

**Your own voice instead:** record the words of `voice.json`, say so here, and put the files in place of these (SOUND_NOTES.md, section 3c).
