# One shot test: face, lips, mood, body, skin (for OpenBlendEye and later work)

Written Dec 29, 2026, in the cloud. NOTHING here has run on the PC yet. The test copy and step 1 were tried in the cloud (1 fault of the script found and mended). Peregrine itself is not changed by it.
Start only after the PC has finished the story films. Every step goes into /mnt/project-files/strong-pc/CHANGES.md first.
All of it lives in C:\Baibhav\people. To undo: delete that folder. No installers, no PATH, no registry.

## The shot
"The secret" (f_secret), the close picture of Bikram (camera on him from 8.6 s, evening light), test copy only. He says B, the voice Baibhav picked on Dec 29: "घर, घरै धितो राखेर हालेको पैसा थियो त्यो। अनि टिमवाला चाहिँ त्यहीँ बसेर हेरिराको थियो।"
- **Sound for the film copy:** /mnt/project-files/people-test/one-shot/line_48k.wav (B with a breath, 6.58 s). **Sound for the lips (step 3):** one-shot/line_16k.wav (the same take, no room, no breath, 6.33 s). Both start at the same moment.
- **Times of every sound:** one-shot/lips.json, worked out in the cloud with espeak's times moved onto B. The breath sits at 3.2 to 3.8 s, the second sentence starts at 3.81 s.
- **When:** the test copy shows Bikram from 4.7 to 11.9 s, and B's sound starts at 5.0 s. Tried small in the cloud. It can't go on later: he turns his face away at about 11.2 s, and from 13.3 s his arm goes through his head and the jacket tears.
- **So in film time the lips must be shut at 7.31, 9.11 and 10.16 s.** At all three his face is towards us. The mouth there still speaks the film's own line until step 3 gives it B's.
- The voice is OmniVoice: fine for a test, never in anything that is sold or shipped.
- Pictures go to C:\Baibhav\people\out, never into the pictures folder of the films. The game keeps its Google voices and its films.

## Order, one thing at a time. Look at each result before the next.

| Step | What it shows | Needs | Terms he must accept himself |
|---|---|---|---|
| 1 Skin | the same picture with the normal and with less noise cleaning | nothing new | none |
| 2 Face table | do 52 named shapes sit right on our people | 2 Google files, 2.7 min of downloads at 50 Mbit/s or less | none (Apache 2.0) |
| 3 Lips | does the mouth fit Nepali sound | Audio2Face | NVIDIA Open Model License: read it, using it means accepting it. Audio2Emotion only if way A is taken |
| 4 Mood | brows, eyes and head from an allowed clip | GNM Prediction, one CREMA-D clip | none found (Apache 2.0; CREMA-D is ODbL, needs credit) |
| 5 Body | a written movement on our skeleton | Kimodo | NVIDIA Open Model License |
| 6 Cloth | one shirt, only if 1 to 5 look good | NeDO | none, IF the clean weights are used |

**Files for the PC** (the scripts, both sounds, the times): branch claude/project-thread-v2zikj, folder tools/story/one-shot. Put them in C:\Baibhav\people\tools; steps 1 to 3 use them from there.

### Folder and window (PowerShell, one line at a time)
```
New-Item -ItemType Directory -Force C:\Baibhav\people\models, C:\Baibhav\people\out, C:\Baibhav\people\cache
. C:\Baibhav\log\env.ps1
$env:HF_HOME = "C:\Baibhav\people\cache\hf"
$env:UV_CACHE_DIR = "C:\Baibhav\people\cache\uv"
$env:PIP_CACHE_DIR = "C:\Baibhav\people\cache\pip"
$env:TORCH_HOME = "C:\Baibhav\people\cache\torch"
$env:TEMP = "C:\Baibhav\people\cache"
$env:TMP = $env:TEMP
Set-Location C:\Baibhav\people
```
Check that env.ps1 puts uv and git on this window's path only. These settings last for the window, nothing is saved.

### 1 Skin
Make the test copy (it only reads the films folder), then draw one face three times. The first gives the lamp's numbers in its log; they must be the same all three times.
```
python tools\one_shot_copy.py C:\Baibhav\films C:\Baibhav\people
$env:ACTS = "C:\Baibhav\films\tools\film\made\acts"
$env:PLACES = "C:\Baibhav\films\tools\film\made\places"
Copy-Item -Recurse C:\Baibhav\films\tools\film\made\worn C:\Baibhav\people\worn
$env:WORN = "C:\Baibhav\people\worn"
$env:GNM = "<path of gnm_body.npz on the PC>"
$env:GPU = "0"
Set-Location C:\Baibhav\people\film\blender
python film.py f_secret C:\Baibhav\people\out\skin40 1920 1080 40 "10.16"
python film.py f_secret C:\Baibhav\people\out\skin400 1920 1080 400 "10.16"
$env:CLEAN = "0"
python film.py f_secret C:\Baibhav\people\out\skin400raw 1920 1080 400 "10.16"
Remove-Item Env:CLEAN
```
"python" is the PC's own film Python, the one two.ps1 uses. WORN is a copy because the code may write new clothes into it.
Already seen in the cloud with 40 samples (one-shot/skin 40 samples.jpg: cleaned, not cleaned, half and half): the cleaned face keeps its wrinkles and pores, and without cleaning it is only noise. So the cleaning is NOT what makes a near face look flat. Still open: Kaji's far face in the car, and if 400 samples bring back finer hair and skin. If skin40 and skin400 look the same, skip this and go on.
The moving test: `python film.py f_secret C:\Baibhav\people\out\shot 1920 1080 40 "4.7:11.9"`, 173 pictures, about 27 minutes on this card at 9.4 s each. Only after step 3.

### 2 Face table (named shapes to our 383 face numbers)
Better than the table in the write-up: Google itself ships a version 4 head with 68 named shapes. So the table can be made from Google's own files, for the version our people use.

| File | Bytes | SHA-256 |
|---|---|---|
| https://huggingface.co/google/gnm-v4/resolve/main/v4_0/gnm_head.npz | 53,838,789 | 89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44 |
| https://huggingface.co/google/gnm-v4/resolve/main/v4_0/gnm_openxr_head.npz | 33,613,623 | 92b12b276fa9612c529ff58ff68847691ba31ec3551f498f8f7e32a5dc544229 |
| gnm_body.npz, already on the PC | 78,725,750 | 262c7a3ff1a3b28926b3b251324a58c465eace7a8d1950c9da28f41db3556353 |
| second opinion: https://huggingface.co/spaces/emlcpfx/gnm-arkit-blendshapes/resolve/main/gnm_arkit_v1.npz (MIT) | 132,582 | not published, write down what comes |

```
curl.exe -L -o models\gnm_head.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/gnm_head.npz
curl.exe -L -o models\gnm_openxr_head.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/gnm_openxr_head.npz
curl.exe -L -o models\gnm_arkit_v1.npz https://huggingface.co/spaces/emlcpfx/gnm-arkit-blendshapes/resolve/main/gnm_arkit_v1.npz
Get-FileHash models\*.npz -Algorithm SHA256
python tools\face_table.py models\gnm_head.npz models\gnm_openxr_head.npz <path of gnm_body.npz> models\arkit_to_gnm_v4.npz models\gnm_arkit_v1.npz
```
face_table.py is in /mnt/project-files/people-test/tools (needs numpy and scipy, both are in the PC's Python). Tried in the cloud on made-up files of the same kind: known shapes came back within 0.02 mm. NOT tried on Google's two real files, they can't be reached from here. It stops by itself if the files don't fit each other.
Send me its printed list. "lost at most" over about 1 mm on jawOpen, mouthClose, mouthPucker, mouthFunnel or eyeBlink is a reason to look before going on.
Then draw Bikram with jawOpen 0.6, mouthPucker 1, mouthSmile 0.7, eyeBlink 1: `Folk.face(w @ B)`, four small pictures.

### 3 Lips
Our sound in, 52 numbers per picture out. Two ways:

**Way B, tried first (no sign-in, no gated file, better for strangers):** NVIDIA's network file run directly with ONNX Runtime.
| File (https://huggingface.co/nvidia/Audio2Face-3D-v3.0/resolve/main/...) | Bytes |
|---|---|
| network.onnx | 724,844,664 |
| model_data_James.npz | 972,958 |
| bs_skin_James.npz | 15,297,809 |
| bs_skin_config_James.json, model_config_James.json, network_info.json | small |

The repository is open, not gated. The runner isn't written yet: the names of the network's inputs are not published in anything I could read. So first only look inside the file and send me the answer:
```
uv venv --python 3.13 a2f
uv pip install --python a2f\Scripts\python.exe onnxruntime-gpu numpy scipy soundfile
curl.exe -L -o models\network.onnx https://huggingface.co/nvidia/Audio2Face-3D-v3.0/resolve/main/network.onnx
a2f\Scripts\python.exe -c "import onnxruntime as o; s=o.InferenceSession(r'models\network.onnx',providers=['CPUExecutionProvider']); print([(i.name,i.shape,i.type) for i in s.get_inputs()]); print([(i.name,i.shape,i.type) for i in s.get_outputs()])"
```
Known from its papers and settings: 16 kHz sound, one second window, half a second steps, 30 pictures each time, 10 moods (sadness, grief, anger, fear, pain and so on), two cleaning rounds, skin of 24,002 points, which bs_skin_James.npz turns into the 52 named shapes.

**Way A, the spare:** the add-on https://github.com/BruzWJ/Audio2Face-blender-addon (GPL 3). It needs Blender 5.2.x (ours is 5.3, so a portable 5.2 zip beside it) and it brings its own NVIDIA parts, no CUDA installer. It also wants Audio2Emotion v3.0, which is GATED: he signs in to Hugging Face, shares his contact details and accepts NVIDIA's own terms for it. Those terms allow it only together with Audio2Face. I could not read its release page (the reading service's limit), so version, size and checksum are to be written down on the day.

Check, in numbers: the lips must be shut on every प फ ब भ म. In B's line that is three times (add 5.0 s for the film's time): 2.31 s (प of पैसा), 4.11 s (म of टिम) and 5.16 s (ब of बसेर), each give or take 0.05 s. The gap of the lips there must be under 1 mm, and the mouth at rest in the stop from 3.1 to 3.8 s of the sound, a little open for the breath. If all three come early or late by the same time, move the whole curve. Then a person's eyes.

### 4 Mood
GNM Prediction from https://github.com/google/GNM (Apache 2.0, Python 3.12 or newer). It downloads its models by itself: about 1.6 GB and 1.9 GB, or a small 33 MB one. It runs on the processor; the makers call the fitting slow and give no time.
```
git clone --depth 1 https://github.com/google/GNM.git
uv venv --python 3.12 gnmpred
uv pip install --python gnmpred\Scripts\python.exe -e "GNM[predict,mitsuba]"
gnmpred\Scripts\python.exe GNM\gnm\prediction\examples\fit_gnm_to_video.py --output=out\own_sample.mp4 --max_frames 24
```
The last line runs their own sample first. RISK: nobody I read has done this on Windows, and some of its parts (JAX, Mitsuba, TFLite) may have no Windows build. If it fails, stop there and write it down: it is a finding for OpenBlendEye too.
Clip: one of CREMA-D (https://github.com/CheyneyComputerScience/CREMA-D), feeling SAD, low or medium. Look at three before picking. Take only brows, lids, eyes and head, smoothed; mouth numbers come from step 3. Never write the person's name or face anywhere.

### 5 Body
Kimodo-SOMA-RP-v1.2, https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2 (NVIDIA Open Model License, paid use allowed, not gated), model.safetensors 1,133,177,724 bytes. At most 10 s, 30 pictures a second, 30 joints. Feet can slide.
It needs a reader for the written words:
- **Pick for a card of 8 GB:** the 0.6B reader https://huggingface.co/ubaada/kimodo-qwen3-0.6b-adapter (69,815,960 bytes) with Qwen/Qwen3-Embedding-0.6B (1,191,586,416 bytes). Its maker measured 2.43 GB on the card. Marked Apache 2.0, but it learned from text of sets like HumanML3D and Motion-X, whose own terms I have not checked. Fine for a private test, to be settled before OpenBlendEye names it.
- **Spare:** NVIDIA's own reader stands on Meta's Llama 3, about 17 GB on the card, or as a shrunk file (LocalAI-io/Llama-3-Kimodo-GGML, Q4_K_M, 5,058,327,904 bytes, SHA-256 c06f2cb6a7615e949bcbb5b582ad35a191338b68b5a51abe17d259ebe574c005). Meta's licence asks for "Built with Meta Llama 3" where it is used. kimodo.cpp has no ready Windows build and wants Visual Studio, so not on this PC.
```
git clone --depth 1 https://github.com/ubaada/kimodo-qwen-adapter
uv venv --python 3.12 kimodo
uv pip install --python kimodo\Scripts\python.exe torch --index-url https://download.pytorch.org/whl/cu128
uv pip install --python kimodo\Scripts\python.exe -r kimodo-qwen-adapter\requirements.txt pygltflib bitsandbytes git+https://github.com/nv-tlabs/kimodo.git
```
Read both requirements files before the last line. If a part wants a compiler, stop: no Visual Studio on this PC.
Three texts, 5 s each: "A man stands still, looks down and breathes out slowly." / "A man stands and rubs the back of his neck, then lowers his arm." / "A man standing shifts his weight to one leg and turns his head away."
Then the 30 joints go onto our 64 by name, feet held by our own leg solver (Folk.leg).

### 6 Cloth
NeDO code https://github.com/zhojyu/nedo (Apache 2.0) with ONLY the clean weights https://huggingface.co/felidai-studio/nedo-clean-v1 (nedo_clean_v1.pt, 461,531 bytes, Apache 2.0 by its maker's word, taught on CMU movement and made-up clothes). The makers' own weights are for research only: don't use them, don't ship them.
The Blender add-on's installer writes to C:\Users and uses winget, so it is NOT run here. If we get this far: the code in its own uv environment inside C:\Baibhav\people.

## Order on the day
1. Films done, card free. 2. Folder and window. 3. Steps 1 and 2: nothing to accept, about 90 MB. 4. Look, send me the pictures and the printed list. 5. Step 3 needs Baibhav's yes to NVIDIA's Open Model License first: ask then, not before. 6. Step 4 any time (3.5 GB, or 33 MB for the small one). Steps 5 and 6 only if the face convinces.

## His to do
- Read and accept NVIDIA's Open Model License before step 3 or 5. Ask him once, with what it says about paid use and credit.
- Only for way A of step 3: sign in to Hugging Face and accept the Audio2Emotion terms.
- Nothing to sign in for steps 1, 2, 4 and 6.

## What I couldn't check from here
- Anything on the real card: speed, memory, or if step 4 runs on Windows at all.
- The checksums of files Hugging Face doesn't print in text. Write them down when they arrive.
- How much of step 3's mouth comes through on our people. That is the test.
