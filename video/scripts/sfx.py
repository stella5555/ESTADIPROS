"""Efectos generados en código (sin assets externos): clic, golpe grave y motor de camión.
Uso (desde la raíz o desde video/):  python video/scripts/sfx.py   → video/public/audio/sfx_{clic,golpe,camion}.wav"""
import math, random, struct, wave
from pathlib import Path

A = Path(__file__).resolve().parent.parent / 'public' / 'audio'
R = 44100

def guarda(nombre, muestras):
    with wave.open(str(A / nombre), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32000)) for x in muestras))

# Clic: tono corto que cae
n = int(R * 0.07)
guarda('sfx_clic.wav', [0.7 * math.sin(2 * math.pi * (1700 - 6000 * i / R) * i / R) * math.exp(-i / (R * 0.012)) for i in range(n)])
# Golpe grave (punch-in): seno que baja de 90 a 45 Hz
n = int(R * 0.4); fase = 0; g = []
for i in range(n):
    fase += 2 * math.pi * (90 - 45 * i / n) / R
    g.append(0.95 * math.sin(fase) * math.exp(-i / (R * 0.09)) * min(1, i / 60))
guarda('sfx_golpe.wav', g)
# Motor de camión: ruido marrón filtrado + armónicos graves con temblor
random.seed(7); n = R * 10; b = 0; lp = 0; m = []
for i in range(n):
    t = i / R
    b = max(-1, min(1, b + random.uniform(-1, 1) * 0.05)); lp += 0.03 * (b - lp)
    motor = 0.5 * math.sin(2 * math.pi * 43 * t) + 0.3 * math.sin(2 * math.pi * 86 * t + 1) + 0.15 * math.sin(2 * math.pi * 129 * t)
    tiembla = 0.65 + 0.35 * math.sin(2 * math.pi * 14 * t)
    env = min(1, t / 0.6) * min(1, (10 - t) / 1.0)
    m.append((0.55 * motor * tiembla + 1.8 * lp) * env * 0.7)
guarda('sfx_camion.wav', m)
print('sfx listos en', A)
