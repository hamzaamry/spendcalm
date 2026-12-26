<img src="assets/icon.png" alt="spendcalm logo" width="96">

# spendcalm

A calm budgeting app for Android that answers one question: **how much can I spend today and still be fine until next payday?**

> **Heads up: this is a personal project.** I built it for my own money, my own habits and my own phone. It's not a product, there's no support, no roadmap, and no promise it fits how you handle money. The code is here because why not. Poke around, steal ideas, fork it, but don't expect it to work for you out of the box. Use at your own risk.

## What it does

- **Safe to spend today:** one number on the home screen. Bills, savings and debt repayments are set aside first; what's left is spread over the days until the next salary.
- **Month = salary to salary:** a budget month runs from your payday to the day before the next one, not the calendar month.
- **Baskets:** optional spending limits for things like groceries or going out, on top of the daily number.
- **Auto entries:** recurring things (office-day coffee, bills) get added for you to confirm or skip.
- **Goals, investments and debts:** savings goals with a monthly plan, manually tracked investments, money you owe or are owed.
- **Insights:** spending by weekday, pace vs plan, categories compared with last month, net worth over time.
- **Month review:** on payday, close the month, carry the leftover over, and match the app against your real bank balance.
- **Copy for Claude:** copies a text summary of the month (no notes, no names) to paste into an AI chat for advice.
- **Reminders, app lock** (fingerprint or screen lock) **and JSON backups** to a folder of your choice.

Currency is the Tunisian dinar (TND, 3 decimals). There's no multi-currency support.

## Privacy

Everything stays on the phone in a local SQLite database. No accounts, no server, no analytics, no bank sync. Your data doesn't leave the device unless you export a backup or copy the summary yourself.

The app makes one kind of network request: once a day it asks GitHub for the latest version, and it downloads the update if you accept it. It sends nothing about you or your money, but GitHub sees the phone's IP address, as with any request. Turn the daily check off in **Settings -> About**.

## Stack

Expo (React Native) + TypeScript, expo-router, expo-sqlite. Android only.

## Run it

```sh
npm install
npm test               # engine unit tests
npx expo run:android   # build and install on an emulator or a connected phone
```

Release APK: `npx expo prebuild -p android`, then `cd android && ./gradlew assembleRelease`. The APK lands in `android/app/build/outputs/apk/release/`.

## Releases

Pull request titles look like `type(scope): what changed`, and the type sets the next version: `feat` is a minor, `fix`, `improve`, `perf` and `revert` are a patch, `!` before the colon is a major, anything else doesn't release. Releases are manual for now: **Actions -> Release -> Run workflow** releases what is pending. The signed APK is on the [releases page](https://github.com/hamzaamry/spendcalm/releases).

A local release build uses the key described in `~/.config/spendcalm/keystore.properties`, or the debug key without it. An app signed with one key can't be updated by an APK signed with another.

### Updates

When a new version is out, the app offers to download it, then opens Android's installer for you to confirm. The first time, Android also asks you to allow installs from spendcalm. Your data stays. **Settings -> About** shows the installed version and checks on demand. Versions before this feature (1.1.0 and older) have to be updated by hand once.

## Layout

- `src/engine/`: pure money logic (periods, plan, safe-to-spend, goals, debts, insights), covered by the tests in `__tests__/`
- `src/db/`: SQLite schema, migrations and queries
- `src/state/FinanceProvider.tsx`: loads data and derives everything the screens show
- `app/`: screens (expo-router)

## License

[MIT](LICENSE). Do what you want with it.
