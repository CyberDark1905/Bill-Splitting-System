# Split Bill

Phone-first web app (PWA) for splitting a group bill: scan or type the receipt, match items to friends, copy who owes what.

## Run

```powershell
npm install
npm run dev        # http://localhost:5173 (also printed: a Network URL for your phone on the same Wi-Fi)
npm test           # money, split and receipt-parser tests
npm run build      # production build in dist/
```

## Publishing updates

Live at https://split-bill-omega-seven.vercel.app. The Vercel project is connected to this GitHub repo, so **every push to `main` deploys automatically** (about 30 seconds).

```powershell
git add -A
git commit -m "Describe the change"
git push
```

Installed copies on phones pick up the new version the next time the app is closed and reopened. Bills and friends live in the phone's local storage, so updates never touch them, as long as the app stays on the same web address.

## How it works

1. **People**: tick who came and mark who paid. Names are saved on the device.
2. **Items**: take or choose a receipt photo (on-device OCR with Tesseract.js), or add items by hand. Service, SST, discount and rounding lines go under charges.
3. **Match**: pick one or more friends, then tap their items. Several friends on one item means it's shared. "Split into N" breaks `3x Teh Ais` into 3 separate items. Each charge has its own "Split between how many people?" checklist.
4. **Summary**: shows per-person totals with checks against the receipt, copy or WhatsApp the message, and tick off who has paid you back.

All money is stored as integer sen. Leftover sen from uneven splits go to the first people, so totals always add up exactly.

## Code map

- `src/lib/money.ts`: parse, format and split sen
- `src/lib/split.ts`: per-person totals and quantity splitting
- `src/lib/summary.ts`: the copy/paste message
- `src/lib/parseReceipt.ts`: OCR text → items and charges
- `src/lib/ocr.ts`: image preprocessing and Tesseract
- `src/store/useStore.ts`: Zustand store persisted to localStorage
- `src/screens/*`: Home, People, Items, Assign (Match), Summary
