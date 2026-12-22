# Vocaline

Open [index.html](index.html) in Edge or Chrome. Choose **Library** to open a prepared song or **Import song** for a temporary session. Audio stays on your device.

- Each library song plays in its original key. **Use backing track** removes the lead vocal while keeping the same melody graph.
- **Target octave** moves the green melody by an octave without changing playback. Prepared songs start one octave lower on the graph.
- Wear headphones and select **Turn on mic** to see your voice in yellow. Dotted lines connect gaps and large pitch jumps.
- Set **A** and **B** during playback, then enable **Loop**. Changing songs clears your microphone trace.
- Temporary imports estimate pitch from the full mix and may follow instruments. Library songs use a melody extracted from isolated vocals.

## Project layout

| Path | Contents |
| --- | --- |
| index.html | Shared player for all songs |
| src/ | Studio, library, pitch detection and styles |
| tools/ | Offline audio processing and library generation |
| tests/ | Pitch and browser tests |
| docs/lessons.md | Singing lesson notes |
| library/catalog.json | Generated song list |
| library/crossroads/ | Example song folder with metadata.json, melody.json, original.mp3, instrumental.mp3 and vocals.wav |
| models/vocal-separation.onnx | Shared vocal separation model |
| practice/ | Legacy shortcut and local Python environment |

## Add a library song

Install Node.js, FFmpeg and Python with numpy, scipy and onnxruntime. Place UVR-MDX-NET-Inst_HQ_3.onnx at models/vocal-separation.onnx. The tool uses practice/env/Scripts/python.exe when present, otherwise python on PATH.

From the project root, run the following with your song details.

~~~powershell
node tools/add-song.js song-title "D:\Music\song.mp4" "Song title · Artist" A 12
~~~

Use the song title as a unique lowercase ID with letters, digits or hyphens. Add the artist or version if titles collide. When renaming a song folder, add its old ID to the optional `previousIds` array in metadata.json and rebuild the catalog to preserve old links. The key is a label only. Use sharp names like "F#". The optional final number sets the starting position in seconds. Refresh Vocaline when processing finishes.

## Back up or restore songs

Copy each song folder under library/ to back it up. The app reads a generated script per song from library/.cache/ so it can run directly from disk. After restoring, editing or removing song folders, run `node tools/catalog.js` to rebuild the catalog and playback cache. The melody array contains MIDI pitches at 25 frames per second. Null values mark gaps.

The library, model and Python environment are excluded from Git. Playback needs no AI model. The model is used only to prepare new songs.

## Tests

Run npm ci, then npm test. With the local LULA library installed, run npm test -- --practice to check the library and backing track as well. Tests use Edge with simulated microphone input.
