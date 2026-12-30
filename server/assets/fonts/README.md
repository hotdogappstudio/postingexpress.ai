# PDF fonts (Noto TTF)

Used by `server/services/scan/pdfFonts.ts` so Chinese, Japanese, Korean, Thai and Vietnamese labels in scan-report PDFs are readable. Helvetica cannot draw those scripts (or Vietnamese diacritics). Malay, Indonesian and Filipino keep Helvetica.

PDFKit needs **TTF** for CJK (many Noto OTFs draw blank or garbage). CJK faces come from the `@reogrid/font-*` packages; Thai and Vietnamese are fetched from Google’s Noto repo.

| Language | File | Source |
|---|---|---|
| zh-hk, zh-tw | NotoSansTC-Regular.ttf | `@reogrid/font-tc` |
| zh-cn | NotoSansSC-Regular.ttf | `@reogrid/font-sc` |
| jp | NotoSansJP-Regular.ttf | `@reogrid/font-jp` |
| kr | NotoSansKR-Regular.ttf | `@reogrid/font-kr` |
| th | NotoSansThai-Regular.ttf | fetch |
| vi | NotoSans-Regular.ttf | fetch |

```bash
npm run fonts:pdf
```

Also runs from `postinstall`. Copied/downloaded files are gitignored; packages ship on install.
