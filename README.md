# Tea Tracker

A Windows app to see the teas you have at home, pick one for the moment and mix them.

- **My teas:** search and filter by mood, brand, type or ingredient, with ingredients, caffeine, brewing and cautions
- **What should I drink?** Night, energy, focus, calm, after food, sore throat, cozy or fruity
- **Try a mix:** ready-made mixes, or let it invent one from the teas you have
- **Count:** full boxes and single bags

## Install

Download `Tea-Tracker-Setup-x.y.z.exe` from [Releases](https://github.com/yogeshdasa-droid/tea-tracker/releases/latest) and run it. Windows may say the publisher is unknown, because the app is not signed. After that it updates itself.

Your counts, ratings and notes stay on your PC, in `%APPDATA%\Tea Tracker`.

## Develop

```
npm install
npm test
npm run dist
```

To release: `npm version patch`, then `git push --follow-tags`. GitHub Actions builds the installer and publishes it.

The teas are in `data/teas.js`.

## Notes

Uses described in the app are mostly traditional, not proven medicine, and the cautions are not a complete list. Product names and pictures belong to their brands. This is a personal hobby project and is not connected to any of them.
