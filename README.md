<p align="center">
  <a href="https://claudiu1910.github.io/snow-globe/"><img src="assets/og.jpg" alt="A snow globe on a wooden table by a snowy window, under the words „Ai primit un glob de zăpadă”" width="100%"></a>
</p>

# Snow Globe 🎄

A Christmas postcard you have to shake. Write a name and a wish, send the link, and let them step inside. The whole experience is in Romanian.

**[Open the globe](https://claudiu1910.github.io/snow-globe/)**

<p align="center">
  <img src="docs/1-arrive.jpg" width="24%" alt="A closed globe with the name Maria on its brass plate">
  <img src="docs/2-snow.jpg" width="24%" alt="Snow swirling in the globe while the village lights up">
  <img src="docs/3-inside.jpg" width="24%" alt="Inside the village, with the name Maria written in snow under the northern lights">
  <img src="docs/4-postcard.jpg" width="24%" alt="The finished postcard with a stamp and a North Pole postmark">
</p>

## What happens ❄️

Someone opens your link and finds a snow globe with their name on it. They shake their phone, or drag the globe, until the snow flies and the village lights up. A music box starts playing, and they are pulled through the glass into the village, where the snow spells their name under the northern lights. At the end they get a postcard to keep.

## Send one 💌

Open the site, fill in **Pentru cine?** (their name), **De la cine?** (yours) and, if you like, a message, then tap **Trimite globul**.

There are no accounts and no backend. The names and the message travel inside the link itself, after the `#`, which your browser does not send to the web host. They are encoded, not encrypted, so anyone who has the link can read them.

## How it's made 🛠️

Plain HTML and JavaScript with no build step. [Three.js](https://threejs.org/) draws the scene, a custom shader bends the light through the glass, and the snow reacts to how hard you shake. The wind, bells and music box are synthesised with the Web Audio API, so there are no audio files. The 3D model ships gzipped, about 2 MB, and is unpacked in the browser.

| Path | What's in it |
| --- | --- |
| `index.html` | The page and its styles |
| `src/app.js` | The 3D scene, the story, the postcard and the link format |
| `src/sound.js` | All the sound |
| `assets/` | The 3D model and the link preview picture |
| `docs/` | Screenshots for this page |

## Run it yourself 💻

```bash
git clone https://github.com/claudiu1910/snow-globe.git
cd snow-globe
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from disk won't work. Shaking a phone needs HTTPS, so on a plain local server drag the globe instead.

It needs a reasonably recent browser (on iPhone, iOS 16.4 or newer). If you host your own copy, change the `og:image` address in `index.html` so link previews point to your site.

## Credits 🎁

The globe is [Giant Snow Globe](https://vinish.dev/free-3d-models/premium-christmas) by vinish.dev, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and modified. Full credits are in [CREDITS.md](CREDITS.md).
