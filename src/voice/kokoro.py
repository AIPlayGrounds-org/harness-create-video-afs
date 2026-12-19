# Python · Sintetiza la narración con Kokoro ONNX. Lo llama narration.mjs con el Python de .venv.
"""Synthesize a Spanish narration and emit draft caption timings."""
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro


def synthesize(request):
    root = Path(request["models"])
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(
        str(root / "kokoro-v1.0.onnx"), sess_options=options, providers=["CPUExecutionProvider"]
    )
    engine = Kokoro.from_session(session, str(root / "voices-v1.0.bin"))
    sentences = re.split(r"(?<=[.!?;])\s+", request["text"].strip())
    samples = []
    cues = []
    cursor = 0
    rate = 24000
    for index, sentence in enumerate(sentences):
        audio, rate = engine.create(sentence, voice=request["speaker"], speed=1.0, lang="es")
        if index > 0:
            pause = np.zeros(round(rate * 0.12), dtype=np.float32)
            samples.append(pause)
            cursor += len(pause)
        offset = 0
        words = sentence.split()
        groups = [" ".join(words[i:i + 6]) for i in range(0, len(words), 6)]
        length = sum(map(len, groups))
        for group in groups:
            end = offset + len(audio) * len(group) / length
            cues.append({"start": (cursor + offset) / rate, "end": (cursor + end) / rate, "text": group})
            offset = end
        samples.append(audio)
        cursor += len(audio)
    track = np.concatenate(samples)
    pcm = (np.clip(track, -1.0, 1.0) * 28672).astype("<i2")
    with wave.open(request["output"], "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(rate)
        stream.writeframes(pcm.tobytes())
    return cues


if __name__ == "__main__":
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(synthesize(json.load(sys.stdin)), ensure_ascii=False))
