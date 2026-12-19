# Madame Maxine live voice and fortune screen

Built by Greg Gorman with Max (OpenAI Codex). This is the current conversational
runtime, alongside the original Pygame prototype in the parent directory.

## What is working

- Raspberry Pi 5, reSpeaker XVF3800 directly attached over USB, Tzumi Bluetooth
  output, browser WebRTC to OpenAI. Requests/key handling stay on the Pi.
- Four-stage guest UI, voice-or-touch interview choices, short outlandish fortunes,
  affectionate merciless roasts and one reaction before farewell/automatic close.
- Browser microphone tracks stay muted through startup and speaker playback, then
  open at the green cue. Response-specific generation/playback tracking prevents
  late events from an older reply reopening the microphone. A 1.2 s tail remains.
  Hardware direction LEDs do not indicate whether cloud transmission is open.
- Reply generation requires recognized words; VAD alone cannot cause a reply.
  800 ms onset buffer, 1100 ms silence threshold. Full-duplex acoustic cancellation
  did not pass; explicit turn-taking is intentional.
- Native ALSA 16 kHz stereo capture selects the right ASR channel and streams
  through a private in-memory FIFO to the browser at 48 kHz mono. No room audio is
  written to files by this runtime. Stop terminates capture and restores the older
  worker if it was active before the session.
- The persona and accent reminder accompany every reply. French delivery may
  briefly slip for an explicitly prompted joke, then returns. Guests' unexpected
  words become fortune material, rather than forcing exact multiple-choice labels.
- One silence reminder, three-minute wrap-up and four-minute absolute encounter
  limit. A failed farewell has a bounded fallback. Captions clear for the next guest.
- During a reading, the optional **Show Madame a picture** button captures one
  640×360 still from the Arducam, sends it to the current Realtime session, and
  asks Madame to acknowledge it and repeat the current question. The camera is
  visibly indicated, limited to three attempts per encounter, and uses memory
  only. If capture fails, the normal reading resumes. No live video stream,
  face identification, household controls, private Max profile or live laser
  control. Configure another compatible camera with `MADAME_CAMERA_DEVICE`.

## Install and launch

Keep the parent prototype installed at `~/madame-maxime` so its private key loader
and existing Python virtualenv are available. Install this directory's contents at
`~/madame-live-voice`. Install `requirements.txt` into that environment using
`.venv/bin/python -m pip`. Runtime tools include ffmpeg, pactl/PipeWire, ALSA capture,
Chromium and working Bluetooth audio. Hardware IDs/source names in `server.py`
match the verified installation and must be adapted for other devices.

The key is loaded from the owner's private Madame configuration; never commit it.
The broker binds **127.0.0.1:8792** and checks Host/Origin on actions. Its service
and UI definitions are in `deploy/`. Install them as user services and launch:

```sh
systemctl --user start madame-live-ui.service
```

Return to office stops the session and closes the separate voice window. The
normal office display and DMX broker are not replaced. Do not automatically enable
these units at boot unless intentionally changing the appliance's role.

## Verification

From the repository root:

```sh
python3 -m unittest discover -s live_voice -p 'test_*.py'
node --test live_voice/test_*.cjs
node --check live_voice/static/app.js
```

Tests mock external requests; they do not need a key or microphone. Optional CDP
checks in the helper scripts require an explicit loopback tunnel to the development
browser, and live provider checks incur usage. Synthetic tests cannot establish
acoustic quality; the verified hardware path was also tested with Greg on the Pi.
No recordings or screenshots containing guest/family data are part of this source.

[OpenAI WebRTC documentation](https://developers.openai.com/api/docs/guides/voice-webrtc)
provides the provider protocol reference. Root project docs cover the older
prototype and hardware bring-up history.
