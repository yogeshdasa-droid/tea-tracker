# Tea Tracker

A Windows app to see the teas you have at home, pick one for the moment and mix them.

- **Today:** one tea or a mix for the moment: night, energy, focus, calm, after food, sore throat, cozy or fruity. It learns from your ratings, asks how each new tea was, and asks at the last bag whether to buy it again
- **Shelf:** all your teas with search and filters, ingredients, caffeine, brewing and cautions, and counting of full boxes and single bags
- **History:** what you drank, on which days and at what times, with a calendar, and who had it
- **Shopping:** what you want to buy again; favorites that run low add themselves
- **Settings:** what to leave out, caffeine time, who drinks tea here (each with their own ratings), backup, phone
- Closing the window keeps it running next to the clock, so the timer and phone keep working (you can switch that off)
- Best-before dates typed as they are on the pack, a brewing timer with real birds singing, your own teas and your own mixes
- **Phone:** use it on a phone on the same Wi-Fi, by scanning a code

## Install

Download `Tea-Tracker-Setup-x.y.z.exe` from [Releases](https://github.com/yogeshdasa-droid/tea-tracker/releases/latest) and run it. Windows may say the publisher is unknown, because the app is not signed. After that it updates itself.

Your counts, ratings, history and notes stay on your PC, in `%APPDATA%\Tea Tracker`, with a copy for each of the last 30 days you used it in `backups`. The phone connection is off until you turn it on, works only inside your home network, and needs the secret code.

## Develop

```
npm install
npm test
npm run dist
```

To release: `npm version patch`, then `git push --follow-tags`. GitHub Actions builds the installer and publishes it.

The teas are in `data/teas.js`.

## Notes

Uses described in the app are mostly traditional, not proven medicine, and the cautions are not a complete list. Product names and pictures belong to their brands. The bird recordings are shortened versions of [Réveil des oiseaux](https://commons.wikimedia.org/wiki/File:R%C3%A9veil_des_oiseaux.ogg) by Joseph Sardin (CC0) and [Common Blackbird XC553259](https://commons.wikimedia.org/wiki/File:Turdus_merula_-_Common_Blackbird_XC553259.mp3) by Marie-Lan Taÿ Pamart ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); the shortened version has the same licence). This is a personal hobby project and is not connected to any of them.
