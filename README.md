# Hole Lotta Wall

A game show where the walls come at you. Make the shape of the hole, or end up in the ball pit.

**[Play Hole Lotta Wall](https://satyarr.github.io/hole-lotta-wall/)**

![Hole Lotta Wall](static/cover.jpg)

## How to play

- **Copy the shape** in the wall with your arms before it reaches you.
- **Step aside or crouch** when later walls ask you to.
- **Speed rounds** arrive every seven walls.
- **Three hearts** to last the show, and stars for new outfits.

No camera? Pick the card that matches the hole. Click or tap it, or press left, up or right.

## Three ways to use a camera

1. **Laptop, or a TV with a webcam:** choose *Use this screen’s camera*.
2. **Any TV with a web browser:** choose *Use a phone as the camera*, scan the code with your phone and prop the phone up by the TV.
3. **On a phone:** prop it up, step back and play on its own screen.

Menus work by hand too. Point at a button and hold, or raise both hands to start.

## Privacy

The camera picture is processed on the device that films it and is never sent or saved. When a phone is the camera, only the positions of your joints go to the big screen, directly between the two devices. PeerJS’s public server introduces them to each other.

## Run it yourself

```
npm install
npm start
```

Then open http://localhost:5173. The site is built into `docs/`, which GitHub Pages serves. Cameras only work on `localhost` or over HTTPS.

Built with three.js, MediaPipe Pose Landmarker and PeerJS. All scenery, characters, sounds and music are generated in code. Third-party licences are in [docs/licenses.txt](docs/licenses.txt).
