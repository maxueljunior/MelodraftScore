# Item L23t: how the service reads the audio it is sent, in one place for the probe and for the three converters. The file
# comes from anyone, and what its header says of it may be wrong or a lie (a FLAC of 50 MB can open into days of silence):
#   - it is read only as what its first bytes say it is (files.mjs gives it that extension), and from the disk only;
#   - its length is counted by decoding it (seconds), and nothing is decoded past AUDIO_MAX_SECONDS (config.mjs);
#   - at most two channels and 48 kHz are written to the disk (up to that, the audio goes on just as it was).
import json
import os
import subprocess
import sys

MAX_SECONDS = float(os.environ.get('AUDIO_MAX_SECONDS') or 600) + 5


def _input(source):
    return ['-protocol_whitelist', 'file', '-f', os.path.splitext(source)[1][1:].lower()]


def header(source):
    """(sample rate, channels, seconds) by the file's header; None when it is not the audio its name says."""
    run = subprocess.run(['ffprobe', '-v', 'error', *_input(source), '-select_streams', 'a:0', '-show_entries',
                          'format=duration:stream=sample_rate,channels', '-of', 'json', source], capture_output=True, text=True, timeout=50)
    data = json.loads(run.stdout or '{}')
    if run.returncode != 0 or not data.get('streams'):
        return None
    stream = data['streams'][0]
    return int(stream['sample_rate']), int(stream['channels']), float(data['format'].get('duration') or 0)


def _command(source, *output):
    return ['ffmpeg', '-nostdin', '-v', 'error', *_input(source), '-t', str(MAX_SECONDS), '-i', source, '-vn', *output]


def seconds(source, rate=8000):
    """The length of the audio, counted; past MAX_SECONDS, what the header says when that is longer."""
    limit = int(MAX_SECONDS * rate) * 2
    with subprocess.Popen(_command(source, '-ac', '1', '-ar', str(rate), '-f', 's16le', '-'), stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as run:
        size = 0
        while size < limit and (block := run.stdout.read(65536)):
            size += len(block)
        run.kill()
    counted = size / 2 / rate
    return max(counted, header(source)[2]) if size >= limit else counted


def decode(source, target, rate=None):
    """source as a WAV of 32-bit floats in its own rate and channels (or in rate)."""
    own, channels, _ = header(source)
    rate = rate or min(own, 48000)
    ways = (['-ac', '2'] if channels > 2 else []) + (['-ar', str(rate)] if rate != own else [])
    # (-fs: the size too, should the times written in the file not advance)
    size = int(MAX_SECONDS + 1) * rate * min(channels, 2) * 4 + 4096
    subprocess.run([*_command(source, *ways, '-c:a', 'pcm_f32le', '-fs', str(size)), target], check=True)


def say(**what):
    """Item L27: how far the program is, for the person who waits (progress.mjs reads it): one line of stderr."""
    print('melodraft: ' + json.dumps(what, separators=(',', ':')), file=sys.stderr, flush=True)
