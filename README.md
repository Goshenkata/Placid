# Placid

Placid is a browser extension that blurs text about topics you don't want to see. You write a topic, such as "football", and an AI model on your computer finds the text about it.

| Without Placid | With the topic "football" |
| --- | --- |
| ![A news page with two football stories](docs/images/before.png) | ![The same page with the football stories blurred](docs/images/after.png) |

- **Private:** the text you read never leaves your computer. See the [privacy policy](PRIVACY.md).
- **Understands meaning:** it looks for the topic, not for exact words.
- **You stay in control:** click blurred text to show it, or pause Placid on any site.

Placid is an early beta, so it sometimes blurs too much or misses something.

## How to use it

1. Click the Placid icon and download the model. You only need to do this once.
2. Add a topic.
3. Browse as usual.

In the settings you can edit your topics and choose how much Placid hides.

![The settings page with two topics](docs/images/rules.png)

## Install from source

You need Node.js 26 and npm 12.

```bash
npm ci
npm run build
```

**Chrome 140 or newer:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose this folder.

**Firefox 150 or newer:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on" and choose `manifest.json`.

Placid is faster with a graphics card that supports WebGPU, but it also works without one.

## Package for the stores

The store packages are built on Linux with Node.js 26.15.1 and npm 12.2.3. On another npm version, first run `npm install -g npm@12.2.3`.

```bash
npm ci
npm run build
zip -r placid.zip manifest.json LICENSE dist src/content.css src/resources/icons src/background/offscreen.html src/resources/ui/*/*.html
```

The build writes the minified code to `dist`. Its source is in `src`, and `package-lock.json` fixes the version of every library.

## Development

```bash
npm run watch   # rebuild when a file changes
npm test
npm run lint
```

## License

[MIT](LICENSE). The AI models have their own licenses.
