# Vitrine

A design editor that runs in your browser. No account, nothing to install.

- 24 original templates, 3,600 icons, shapes, frames, patterns, charts, tables and QR codes
- Free public domain photos and art, searched from inside the editor
- One-click background removal that runs on your own device
- Text effects, gradients, curved text, 23 font families (three also cover Arabic), and your own fonts
- Photo filters, two-colour effects, blend modes, crop and shadows
- Layers, groups, smart guides, copy and paste look, command search (Ctrl+K)
- Multi-page designs, entrance animation, page transitions and a presenting mode
- Resize to several sizes at once, fill a design from a spreadsheet, find and replace, earlier versions
- Brand kit with colours, fonts and logos
- Export to PNG, JPG, WebP, PDF, video and an editable design file

## Where designs are kept

In this browser, on this device. Closing the tab is fine. Clearing the browser's site data deletes them, so use **More > Back up all designs** on the home page for anything you care about.

Nothing you make is uploaded. Photo search sends only your search words to Wikimedia Commons or the Art Institute of Chicago.

## Run it yourself

On Windows, double-click `Start Vitrine.cmd`. Anywhere else, run `python serve.py 4720` and open http://localhost:4720.

It is plain JavaScript with no build step.

## Limits

Text in a PDF is saved as part of the picture. Video records in real time. There is no syncing between devices and no shared editing. The background remover downloads about 19 MB the first time it is used.

## Other people's work in here

| What | Licence | Text |
| --- | --- | --- |
| [Lucide](https://lucide.dev) icons | ISC, some MIT | `data/LICENSE-lucide.txt` |
| [Phosphor](https://phosphoricons.com) icons | MIT | `data/LICENSE-phosphor.txt` |
| [ONNX Runtime Web](https://onnxruntime.ai) | MIT | `vendor/LICENSE-onnxruntime.txt` |
| [U²-Net](https://github.com/xuebinqin/U-2-Net) model | Apache 2.0 | `vendor/LICENSE-u2net.txt` |
| Fonts | SIL Open Font License, Permanent Marker is Apache 2.0 | `fonts/licenses/` |
