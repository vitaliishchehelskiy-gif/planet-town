#!/usr/bin/env python3
"""Makes assets/audio/*.mp3: the score below is played by FluidSynth on recorded instruments
(FluidR3_GM soundfont, MIT licence) and packed by ffmpeg.

    apt-get install fluidsynth fluid-soundfont-gm ffmpeg && python3 tools/make-audio.py [name ...]

Every planet keeps its own scale and pace. A music file is one loop plus TAIL seconds of ringing out: the game
starts the next pass at the loop point while the tail still sounds (LOOPS in src/audio/music.js)."""
import json, os, random, struct, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'audio')
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
TPB = 480
TAIL = 4

def vlq(n):
    b = [n & 127]
    while n > 127:
        n >>= 7
        b.insert(0, (n & 127) | 128)
    return bytes(b)

class Song:
    def __init__(self, bpm):
        self.bpm, self.ev = bpm, []
    def inst(self, ch, prog, vol=100, pan=64, rev=60):
        if ch != 9: self.ev.append((0, 0, bytes([0xC0 | ch, prog])))
        for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10)): self.ev.append((0, 1, bytes([0xB0 | ch, cc, v])))
    def note(self, ch, beat, dur, key, vel):
        if not 0 <= key < 128: return
        a, b = max(0, round(beat * TPB)), round((beat + dur) * TPB)
        self.ev.append((a, 3, bytes([0x90 | ch, key, max(1, min(127, round(vel)))])))
        self.ev.append((max(b, a + 1), 2, bytes([0x80 | ch, key, 0])))
    def save(self, path):
        d, t = b'\0\xff\x51\x03' + round(60e6 / self.bpm).to_bytes(3, 'big'), 0
        for at, _, msg in sorted(self.ev, key=lambda e: e[:2]):
            d += vlq(at - t) + msg
            t = at
        d += b'\0\xff\x2f\0'
        open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(d)) + d)

# pad / lead / echo / arp / bass: General MIDI programs; feel: arpeggio pattern in beats.
PLANETS = {
    'earth':   dict(root=60, scale=[0, 2, 4, 7, 9],         bpm=76, prog=[0, 3, 1, 2], pad=48, lead=73, arp=24, bass=32, bell=9,   step=0.5, perc='shaker'),
    'mars':    dict(root=62, scale=[0, 1, 4, 5, 7, 8, 10],  bpm=70, prog=[0, 1, 0, 6], pad=49, lead=69, arp=15, bass=35, bell=104, step=0.5, perc='frame'),
    'jupiter': dict(root=50, scale=[0, 2, 3, 5, 7, 8, 10],  bpm=56, prog=[0, 5, 3, 4], pad=52, lead=11, arp=46, bass=43, bell=14,  step=0.5, perc=None, up=1),
    'pluto':   dict(root=64, scale=[0, 2, 4, 6, 7, 9, 11],  bpm=54, prog=[0, 4, 5, 3], pad=49, lead=8,  arp=46, bass=42, bell=10,  step=0.5, perc=None),
    'venus':   dict(root=57, scale=[0, 1, 4, 5, 7, 8, 11],  bpm=64, prog=[0, 1, 5, 4], pad=44, lead=107, arp=12, bass=43, bell=15, step=0.5, perc='drum', up=1),
    'saturn':  dict(root=53, scale=[0, 2, 4, 5, 7, 9, 10],  bpm=60, prog=[0, 6, 3, 4], pad=48, lead=11, arp=4,  bass=32, bell=73,  step=0.5, perc='brush', up=1),
    'europa':  dict(root=62, scale=[0, 2, 3, 7, 9],         bpm=50, prog=[0, 3, 4, 2], pad=52, lead=75, arp=46, bass=42, bell=10,  step=0.5, perc=None),
}

def music(name):
    p = PLANETS[name]
    rnd = random.Random('planet town ' + name)
    s, L, up = Song(p['bpm']), len(p['scale']), 12 * p.get('up', 0)
    key = lambda deg, octv=0: p['root'] + up + p['scale'][deg % L] + 12 * (deg // L + octv)
    s.inst(0, p['pad'], 62, 64, 90); s.inst(1, p['lead'], 88, 74, 85); s.inst(2, p['arp'], 72, 44, 70)
    s.inst(3, p['bass'], 78, 64, 40); s.inst(4, p['bell'], 60, 92, 100); s.inst(9, 0, 52, 64, 50)
    hum = lambda k=0.02: rnd.uniform(-k, k)
    # The melody is built from two short phrases, answered and varied over the chords.
    def phrase():
        t, out, d = 0, [], rnd.choice([2, 4])
        while t < 7:
            l = rnd.choice([1, 1, 1.5, 0.5, 2])
            out.append((t, l, d))
            d = max(-1, min(8, d + rnd.choice([-2, -1, -1, 1, 1, 2])))
            t += l + (rnd.random() < 0.25)
        return out
    A, B = phrase(), phrase()
    chords = p['prog'] * (3 if p['bpm'] >= 70 else 2)
    for i, root in enumerate(chords):
        at, sect = i * 8, i // 4
        third = [root, root + 2, root + 4]
        for d in third: s.note(0, at + hum(), 8.1, key(d, -1 if key(d) > 66 else 0), 58 + rnd.randint(-4, 4))
        s.note(3, at + hum(), 3.8, key(root, -2), 80); s.note(3, at + 4 + hum(), 3.6, key(root + (4 if L > 5 else 3), -2 if i % 2 else -2), 66)
        pat = [0, 2, 4, L, 4, 2] if i % 2 else [0, 4, 2, L, 4, L + 2]
        for k in range(int(8 / p['step'])):
            if sect == 0 and i % 4 == 0 and k < 8 and i == 0 or rnd.random() < 0.14: continue
            d = root + pat[k % len(pat)]
            s.note(2, at + k * p['step'] + hum(0.03), 1.4, key(d, -1 if up else 0), 50 + 14 * (k % 4 == 0) + rnd.randint(-6, 6))
        if i % 4 != 3 or sect % 2:
            for t, l, d in (A if i % 2 == 0 else B):
                if sect == 0 and i == 0 and t < 3: continue
                if rnd.random() < 0.12: continue
                if t == 0: d = min(third, key=lambda c: abs(c - d))      # start each phrase on a chord note
                s.note(1, at + t + hum(0.03), l * 0.95, key(d, 1 - p.get('up', 0)), 68 + rnd.randint(-8, 10))
        else:
            for k, d in enumerate([4, 2, 5, 4]): s.note(4, at + k * 1.5 + hum(), 1.8, key(root + d, 1 - p.get('up', 0)), 58)
        if rnd.random() < 0.6: s.note(4, at + 7 + hum(), 2, key(root + L, 1 - p.get('up', 0)), 44)
        for b in range(8):
            if p['perc'] == 'shaker':
                s.note(9, at + b + hum(), 0.2, 82, 40); s.note(9, at + b + 0.5 + hum(), 0.2, 82, 26)
                if b % 4 == 2: s.note(9, at + b, 0.2, 76, 34)
            elif p['perc'] == 'frame':
                if b % 4 in (0, 3): s.note(9, at + b + hum(), 0.4, 64, 56)
                if b % 2: s.note(9, at + b + 0.5 + hum(), 0.3, 63, 36)
            elif p['perc'] == 'drum' and b in (0, 3, 4): s.note(9, at + b + hum(), 0.6, 41, 46)
            elif p['perc'] == 'brush':
                s.note(9, at + b + hum(), 0.2, 51, 26)
                if b % 4 == 2: s.note(9, at + b, 0.2, 70, 36)
    return s, len(chords) * 8 * 60 / p['bpm']

# ---------- effects: bpm 60, so a beat is a second ----------
def fx(name):
    s = Song(60)
    def run(ch, prog, keys, gap, vel=100, at=0, dur=0.5, vol=110, rev=50, fade=0):
        s.inst(ch, prog, vol, 64, rev)
        for i, k in enumerate(keys): s.note(ch, at + i * gap, dur, k, vel - fade * i)
    perc = lambda k, at=0, vel=100: s.note(9, at, 0.4, k, vel)
    s.inst(9, 0, 110, 64, 40)
    if name == 'tap':     run(0, 108, [79], 0, 105, dur=0.25); perc(76, 0, 42)
    if name == 'click':   perc(75, 0, 60); run(0, 12, [84], 0, 60, dur=0.1)
    if name == 'coin':    run(0, 9, [88, 95], 0.07, 96, dur=0.4); perc(81, 0.07, 60)
    if name == 'build':   perc(77, 0, 115); perc(76, 0.12, 105); perc(41, 0.0, 70); run(0, 12, [60, 67, 76], 0.1, 105, 0.16)
    if name == 'upgrade': run(0, 9, [72, 76, 79, 84], 0.08, 92, dur=0.6); run(1, 46, [60, 64, 67, 72], 0.08, 90, dur=0.8); perc(81, 0.3, 55)
    if name == 'error':   run(0, 12, [51, 46], 0.12, 105, dur=0.2); perc(77, 0, 50)
    if name == 'chest':   run(0, 46, [60, 64, 67, 72, 76, 79, 84, 88], 0.05, 95, dur=1); run(1, 9, [79, 84, 91], 0.12, 84, 0.42, 1); perc(84, 0.35, 60)
    if name == 'comet':   run(0, 46, [96, 93, 89, 86, 84, 81, 77, 74, 72], 0.055, 88, dur=0.7, rev=90, fade=5); run(1, 8, [96, 101], 0.18, 60, 0.1)
    if name == 'fly':     s.inst(0, 119, 100, 64, 80); s.note(0, 0, 1.6, 60, 100); run(1, 46, [48, 53, 55, 60, 65, 67, 72, 77, 79, 84, 89, 91], 0.09, 80, 0.5, 1.2, 110, 90); perc(49, 1.6, 40)
    return s

LEN = dict(tap=0.45, click=0.25, coin=0.9, build=0.9, upgrade=1.6, error=0.6, chest=2.4, comet=1.8, fly=3.2)

def render(name, song, sec, music_file, tmp):
    mid, wav, mp3 = (os.path.join(tmp, name + e) for e in ('.mid', '.wav', '.mp3'))
    song.save(mid)
    subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.7', '-r', '44100', '-o', 'synth.reverb.room-size=0.75', '-o', 'synth.reverb.level=0.6',
                    '-F', wav, SF2, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if music_file:   # even loudness with one fixed gain, so the loop point stays seamless
        out, f = 'music-' + name, f'atrim=0:{sec + TAIL:.4f},afade=t=out:st={sec + 0.5:.4f}:d={TAIL - 0.5}'
        info = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', f + ',ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
        gain = -20 - float(info.rsplit('I:', 1)[1].split('LUFS')[0])
        f += f',volume={gain:.2f}dB,alimiter=limit=0.9:level=0'
        q = ['-b:a', '80k']
    else:
        out, f = name, f'silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:{sec},afade=t=out:st={sec * 0.6}:d={sec * 0.4}'
        info = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', f + ',volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        f += f',volume={-3 - float(info.split("max_volume:")[1].split("dB")[0]):.2f}dB'
        q = ['-ac', '1', '-b:a', '64k']
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', f, '-ar', '44100', *q, '-map_metadata', '-1', os.path.join(OUT, out + '.mp3')], check=True)
    return out

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    want, loops, jobs = sys.argv[1:], {}, []
    for n in PLANETS:
        song, sec = music(n)
        loops[n] = round(sec, 4)
        jobs.append((n, song, sec, True))
    jobs += [(n, fx(n), LEN[n], False) for n in LEN]
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(4) as ex:
        for out in ex.map(lambda j: render(*j, tmp), [j for j in jobs if not want or j[0] in want]):
            print(out, os.path.getsize(os.path.join(OUT, out + '.mp3')))
    print('LOOPS', json.dumps(loops))
