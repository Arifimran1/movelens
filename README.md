# MoveLens

Point your phone at a chess board, confirm the position, and get coached move by move on the live camera view. Runs entirely on the phone, in English and Bangla.

1. **Choose your side and scan.** Scan from your own seat: the side nearest you is taken as yours, and only your moves are suggested. The app finds the board and reads all 64 squares, averaging several camera frames.
2. **Confirm.** Shows the position as a diagram and outlines squares it wasn't sure of. Tap to fix.
3. **Coach.** Stockfish finds the best move. An arrow is drawn on the board itself, with a short reason.
4. **Follow.** Each move you play is picked up from the camera, limited to legal moves.

Hint levels (piece, square, full move) make it a coach rather than an answer key. You can also use a photo, set a position up by hand, or watch the demo.

## Teaching it your board

The board reader was trained by its authors on about 100,000 chess images, but every set and room is different. Each time you confirm a scan, the app compares what it read with what you corrected and learns the difference, on your phone. It only uses what it learned if that reduces mistakes on boards it wasn't taught with. **Teach it your board** on the home screen does this without playing. Use positions from the middle of a game: the starting position taught it almost nothing in tests.

`/bench.html` runs the real reader on 48 labelled photos, as taken and with changed colours, light and focus, with and without teaching. The reader's authors trained on most of these photos, so the unchanged ones look better than a new board will.

**Fair play:** for learning and friendly games. Using it in a rated or tournament game is cheating.

## Run it

```
npm install
npm run model   # downloads the 22 MB board-reading model
npm run dev
npm test
```

Phones only allow the camera over HTTPS, so test on a phone with the Vercel address.

## Deploy to Vercel

Push this folder to a public GitHub repository, then choose **Add New > Project** in Vercel and import it. Vercel detects Vite, so leave the settings as they are. The build downloads the model and serves it from your own site. If that download fails, the app loads the model from Hugging Face instead.

`vercel.json` sets the two headers that let the model use several processor threads. Without them it still works, but reads more slowly.

## How it is put together

| Folder | What it does |
|---|---|
| `src/vision` | Finding and reading the board, learning from corrections, perspective |
| `src/chess` | Positions, the Stockfish worker, and the reasons given for moves |
| `src/ui` | The drawing layer over the camera and the flat diagram |
| `src/demo.ts` | The demo board, with a simulated camera reading |
| `src/main.ts` | The screens |

## Limits

- One picture can't show castling rights or en passant. A king and rook on their home squares are assumed to be able to castle; en passant works for moves played while the app is following.
- Works best with standard Staunton pieces, all four corners in view, and the camera above one player's side.
- With only a few pieces left (roughly six or fewer) the board is often not found. Set it up by hand.
- Moves tapped on the diagram always promote to a queen.

## Licence

GPL-3.0-or-later, because it includes Stockfish: if you publish the app, publish its source too. Other parts and their licences are listed in `public/licences.txt`. The board model and move tracker are by [ChessCam](https://www.chesscam.net) (MIT).

---

Built by Imran Arif, Senior Software Engineer · [Portfolio](https://arifimran1.github.io/) · [LinkedIn](https://www.linkedin.com/in/arifimran1/) · [GitHub](https://github.com/Arifimran1)
