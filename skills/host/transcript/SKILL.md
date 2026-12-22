---
name: transcript
description: 'Use when a recording has to become text - a local audio or video file, a YouTube or other online video link, a lecture, podcast, meeting, interview or voice note - and when the user asks to transcribe, subtitle or write out what was said.'
compatibility: Requires mlx-whisper on Apple silicon, yt-dlp for online sources, and uv for the parakeet-mlx fallback
---

# Transcript

Transcribe on-device only. No cloud, no upload.

## Inputs

- **Source** (required): a local audio/video path or a URL. If missing or nonexistent, ask for it and stop.
- **Destination** (optional): an explicit path anywhere in the message wins. Otherwise write next to the source, named after it (URL: current working directory), and say so in the report. An existing directory means `<dir>/<slug>.md`. Use a filename verbatim.

## Steps

1. **URL only**: `yt-dlp -x --audio-format mp3 -o "$TMPDIR/%(title)s.%(ext)s" "<url>"`. Never copy a local file anywhere.
2. **Transcribe**, language auto-detected:
   `mlx_whisper "<file>" --model mlx-community/whisper-large-v3-turbo --output-format txt --output-dir "$TMPDIR" --condition-on-previous-text False`
   Always keep the last flag; it prevents repetition loops. Warn that the first run downloads ~1.6 GB. Run recordings over ~20 minutes in the background.
   For subtitles, use `--output-format srt` (or `vtt`) and skip steps 4 and 5.
3. **Check for a loop before writing**:
   `sort "$TMPDIR/<name>.txt" | uniq -c | sort -rn | head -3`
   If a line repeats hundreds of times, redo with Parakeet:
   `uv tool install parakeet-mlx`
   `parakeet-mlx --model mlx-community/parakeet-tdt-0.6b-v3 "<file>" --output-dir "$TMPDIR" --output-format txt`
   Parakeet keeps fillers and misspells English terms in Polish speech. Report which engine was used.
4. **Write the transcript**: an origin header (source path or URL, transcription date, model, any one-line context from the user), then readable paragraphs. Only join lines and fix obvious punctuation.
5. **Never paraphrase, summarize, shorten or trim fillers.** A summary is a separate request.
6. If the destination is not writable, name the failed path. Do not pick another.
