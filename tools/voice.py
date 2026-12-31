"""voice.py speak|blend|clone <voice_dir> <work_dir> <from line> <to line> [part] [parts]
speak: Kokoro reads every line. blend: those readings take on the sample's voice.
clone: Chatterbox reads the lines in the sample's voice, three takes each, up to six if a word is wrong; the clearest is kept."""
import difflib, json, os, re, sys
import numpy as np, soundfile as sf

mode, D, W = sys.argv[1:4]
A, B, P, N = (int(x) for x in (sys.argv[4:] + ['0', '1'])[:4])
L = [(i, t) for i, t in enumerate(json.load(open(f'{D}/lines.json', encoding='utf8'))) if A <= i < B][P::N]
if mode == 'speak':
    V = json.load(open(f'{D}/settings.json'))
    from kokoro_onnx import Kokoro
    k = Kokoro(f'{W}/kokoro.onnx', f'{W}/voices.bin')
    for i, t in L:
        a, sr = k.create(t, voice=V['base'], speed=V['speed'], lang='en-us')
        sf.write(f'{W}/k{i:02d}.wav', a, sr)
    sys.exit()

import librosa, torch
from faster_whisper import WhisperModel
REF = f'{W}/ref.wav'
SAY = json.load(open(f'{D}/say.json', encoding='utf8')) if os.path.exists(f'{D}/say.json') else {}  # {name: spelling that makes the voice say it properly}
def spoken(t):
    for a, b in SAY.items(): t = t.replace(a, b)
    return t
w = WhisperModel('small.en', device='cpu', compute_type='int8')
if mode == 'blend':
    from chatterbox.models.voice_encoder import VoiceEncoder
    from chatterbox.vc import ChatterboxVC
    from huggingface_hub import hf_hub_download
    from safetensors.torch import load_file
    m = ChatterboxVC.from_pretrained('cpu'); m.set_target_voice(REF)
    ve = VoiceEncoder(); ve.load_state_dict(load_file(hf_hub_download('ResembleAI/chatterbox', 've.safetensors'))); ve.eval()
    takes, make = 1, lambda i, k: m.generate(f'{W}/k{i:02d}.wav')
else:
    from chatterbox.tts import ChatterboxTTS
    m = ChatterboxTTS.from_pretrained(device='cpu'); m.prepare_conditionals(REF, exaggeration=.5); ve = m.ve
    takes, make = 6, lambda i, k: m.generate(spoken(dict(L)[i]), exaggeration=.5, cfg_weight=.4, temperature=(.6, .7, .8)[k % 3])
norm = lambda s: re.sub('[^a-z ]', '', s.lower()).split()
emb = lambda a: ve.embeds_from_wavs([a], sample_rate=16000).mean(axis=0)
r = emb(librosa.load(REF, sr=16000)[0]); report, parts = [], []
for i, t in L:
    best = None
    for k in range(takes):
        if k > 2 and best[3] == 1: break
        torch.manual_seed(100 * i + k)
        a = make(i, k).squeeze(0).numpy().astype('float32')
        a = librosa.effects.trim(a, top_db=42)[0]
        b = librosa.resample(a, orig_sr=m.sr, target_sr=16000)
        heard = ' '.join(s.text for s in w.transcribe(b, beam_size=5, initial_prompt=', '.join(SAY) or None)[0])
        acc = difflib.SequenceMatcher(None, norm(t), norm(heard), autojunk=False).ratio()
        e = emb(b); sim = float(e @ r / np.linalg.norm(e) / np.linalg.norm(r))
        report.append(dict(line=i, take=k, words=round(acc, 3), match=round(sim, 3), seconds=round(len(a) / m.sr, 2), heard=heard))
        if best is None or 3 * acc + sim > best[0]: best = (3 * acc + sim, a, k, acc, sim)
    report.append(dict(line=i, kept=best[2], words=round(best[3], 3), match=round(best[4], 3), seconds=round(len(best[1]) / m.sr, 2)))
    sf.write(f'{W}/out/{mode}_line{i:02d}.wav', best[1], m.sr)
    parts += [best[1], np.zeros(int(m.sr * .6), 'float32')]
sf.write(f'{W}/out/{mode}.wav', np.concatenate(parts), m.sr)
json.dump(report, open(f'{W}/out/{mode}.json', 'w'), indent=1)
