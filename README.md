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
| index.html | Main page and template for library songs |
| src/ | Studio, library, pitch detection and styles |
| tools/ | Offline audio processing and library generation |
| tests/ | Pitch and browser tests |
| docs/lessons.md | Singing lesson notes |
| practice/ | Local songs, catalog, model and Python environment, excluded from Git |

## Add a library song

Install Node.js, FFmpeg and Python with numpy, scipy and onnxruntime. Place UVR-MDX-NET-Inst_HQ_3.onnx at practice/model.onnx. The tool uses practice/env/Scripts/python.exe when present, otherwise python on PATH.

From the project root, run the following with your song details.

~~~powershell
node tools/add-song.js song-02 "D:\Music\song.mp4" "Song title · Artist" A 12
~~~

Use a unique lowercase ID with letters, digits or hyphens. The key is a label only. Use sharp names like "F#". The optional final number sets the starting position in seconds. Refresh Vocaline when processing finishes.

To move your library, copy practice/*.html, practice/*.song.json and practice/catalog.js alongside the app.

## Tests

Run npm ci, then npm test. With the local LULA library installed, run npm test -- --practice to check the library and backing track as well. Tests use Edge with simulated microphone input.
