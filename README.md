# FPV Tank

A first-person tank fight in a sketchbook. You sit in the Cudgel, a made-up light tank, and fight Rook tanks across Red Acre. There is no server and no build step. The page is static and can be hosted on GitHub Pages.

## Play

Open the field card and draw your commander: name, face, skin, hair, cover, wool, mark, and the Cudgel's paint. **Roll out.**

| Key | What it does |
| --- | --- |
| W / S | Drive forward and back |
| A / D | Swing the hull. The gun does not follow unless you move the mouse |
| Mouse | Lay the turret and the gun. One pixel is one step, with no acceleration |
| Left click | Fire. The shell drops as it flies. Wait out the reload |
| Right click | Hold for the sight glass |
| Esc | Shut the hatch (pause) |

The front plate holds better than the sides. The engine deck is the thin end. Clear three waves.

The sight slider on the card sets how far the gun moves per pixel. It is stored in this browser with the rest of the card.

## Run locally

Modules will not load from a `file://` page. From this folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## GitHub Pages

`.github/workflows/pages.yml` publishes the repository root with GitHub Actions. Until Pages is turned on for the repository, the workflow checks, finds Pages disabled, and stops without deploying. After an owner enables Pages (Settings → Pages → Source: GitHub Actions), a push to `main` or a manual run of the **pages** workflow will publish the game. This repository does not turn Pages on by itself.

## Credits

- [Three.js](https://threejs.org/) r170, MIT. See `vendor/three.LICENSE`.
- [Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand) by Patrick Wagesreiter, SIL Open Font License. See `fonts/OFL-PatrickHand.txt`.
- [Allerta Stencil](https://fonts.google.com/specimen/Allerta+Stencil) by Matt McInerney, SIL Open Font License. See `fonts/OFL-AllertaStencil.txt`.

The tanks, the acre, the commanders, and the drawings are original to this game.
