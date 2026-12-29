# Third-party files in this folder

| File | Project | Version | Licence |
| --- | --- | --- | --- |
| `html2pdf.bundle.min.js` | html2pdf.js | see `html2pdf-LICENSE.txt` | MIT |
| `supabase.js` | @supabase/supabase-js (UMD build), https://github.com/supabase/supabase-js | 2.120.0 | MIT, Copyright (c) 2020 Supabase |
| `qrcode.mjs` | qrcode-generator by Kazuhiko Arase, https://github.com/kazuhikoarase/qrcode-generator | 2.0.4 | MIT, Copyright (c) 2009 Kazuhiko Arase |

Each file loads only when it is needed: the PDF tool when you download a PDF, Supabase when you use an account, the QR maker when a code is shown.
"QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
