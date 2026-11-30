# 0004. Offline voices for Cricket 2027

Accepted on 30 November 2026. The owner chose free voices for #56.

Use Piper 1.8 with the VCTK medium English model pinned at revision `42301ec`.
The play-by-play voice uses speaker profile `p226`. The analyst uses `p225`.
The game ships only the generated speech. Text, pronunciation and delivery
belong to fictional roles and use the original Cricket 2027 script.

The model repository declares MIT. Its voice card identifies VCTK 0.92 and
the Hi-Fi TTS base. Both source corpora carry CC BY 4.0. The generated speech
is distributed under CC BY 4.0 with source attribution in `ASSETS.md`.

- [Piper engine](https://github.com/OHF-Voice/piper1-gpl)
- [Pinned voice card](https://huggingface.co/rhasspy/piper-voices/blob/42301ec/en/en_GB/vctk/medium/MODEL_CARD)
- [VCTK 0.92 source and licence](https://datashare.ed.ac.uk/handle/10283/3443)
- [Hi-Fi TTS source and licence](https://www.openslr.org/109/)

The line bank covers boundaries, dismissals, extras, runs, dots and neutral
play. Each of the two roles has an independent recording for every default
roster name. Captions use the same authored text as the audio. The editor's
custom names appear in captions. The generated player-name audio covers the
default rosters.
