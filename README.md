<p>
<img src="assets/readme/bed.svg" width="100%" align="top" alt="spendcalm for Android. A budget app made for exactly one person. It isn't you. You can still have it, it's free."><img src="assets/readme/sum.svg" width="100%" align="top" alt="30 TND: what you can spend today and still be fine until payday. 1,000 on the card, minus 45 for internet and 100 for groceries, over 28 days."><img src="assets/readme/patches.svg" width="100%" align="top" alt="One number on Home. Bills sleep until the day they leave. What if I buy it? Turn the ring to the price and see what each day until payday gets."><img src="assets/readme/label.svg" width="66%" align="top" alt="100% kept on this phone. No server, no account, no tracking, no bank sync. Dinars only. Backups only if you ask for one."><a href="https://github.com/hamzaamry/spendcalm/releases/latest"><img src="assets/readme/download.svg" width="34%" align="top" alt="Download the APK"></a>
</p>

**This is a personal project.** I built it for my own money, my own habits and my own phone. No support, no roadmap, and no promise it fits how you handle money. Steal ideas, fork it, use it at your own risk.

<details>
<summary><b>Everything it does</b></summary>

- **Safe to spend today:** one number on the home screen. Automatic payments, savings and baskets are taken out first; what's left is spread over the days until the next salary.
- **What if I buy it?** Turn the ring to a price and see what each day until payday would look like, and a better idea when buying now would hurt: wait for the salary, use savings, or save up. Nothing is saved.
- **Month = salary to salary:** a month runs from your payday to the day before the next one, not the calendar month. On payday, one sheet splits the salary between goals, baskets and free money.
- **Cards:** normal cards, a food-only card and savings. Every payment says where it was paid from, and a food card counts towards your baskets.
- **Baskets:** optional monthly limits for things like groceries or going out. Nothing is created for you.
- **Automatic top-ups:** a salary, meal vouchers, any money that arrives by itself. Pick the card and the day. It counts from the day it arrives.
- **Automatic payments:** rent, a subscription, transport on workdays. They leave by themselves on their day. For bills that come every few months, save a part each month, up to a limit.
- **Automatic savings:** pick an amount, a goal and a day, and it moves there by itself. It is set aside until then, shows in the history, and stops when the goal is full. Your bank still has to do the real transfer: the app only keeps count.
- **Start any day:** already paid something this month? Tap its card and it sleeps until the next one, without touching your money. A basket is half spent? Turn its ring to what's left. Payments from before you added a card only go in the history.
- **Goals and debts:** what to save each month to be ready on time, what you owe and what you are owed.
- **Stats:** where the month went, day by day, what changed, months compared, when you'll reach your goals, and your own habits.
- **Small things:** pay again in one tap, compare the app with your bank, hide amounts, hold a section to move it.
- **Card numbers to pay online**: number, date and code behind your fingerprint, each with a copy button.
- **Reminders, app lock** (fingerprint or screen lock) **and JSON backups**, by hand or every week to a folder of your choice.

Currency is the Tunisian dinar (TND, 3 decimals). There's no multi-currency support.

</details>

## Privacy

Everything stays on the phone in a local SQLite database. No accounts, no server, no analytics, no bank sync. Your data doesn't leave the device unless you export a backup yourself. Card numbers are optional: they are kept outside the database, encrypted with a key that stays on the phone, shown only after a fingerprint or screen lock, and never part of a backup.

The app makes one kind of network request: once a day it asks GitHub for the latest version, and it downloads the update if you accept it. It sends nothing about you or your money, but GitHub sees the phone's IP address, as with any request. Turn the daily check off in **Settings -> About**.

## Under the bed

Expo (React Native) + TypeScript, expo-router, expo-sqlite. Android only.

### Run it

```sh
npm install
npm test               # engine unit tests
npx expo run:android   # build and install on an emulator or a connected phone
```

Release APK: `npx expo prebuild -p android`, then `cd android && ./gradlew assembleRelease`. The APK lands in `android/app/build/outputs/apk/release/`.

### Releases

Pull request titles look like `type(scope): what changed`, and the type sets the next version: `feat` is a minor, `fix`, `improve`, `perf` and `revert` are a patch, `!` before the colon is a major, anything else doesn't release. Releases are manual for now: **Actions -> Release -> Run workflow** releases what is pending. The signed APK is on the [releases page](https://github.com/hamzaamry/spendcalm/releases).

A local release build uses the key described in `~/.config/spendcalm/keystore.properties`, or the debug key without it. An app signed with one key can't be updated by an APK signed with another.

#### Updates

When a new version is out, the app offers to download it, then installs it over itself: tap **Install** and it restarts on the new version, with your data. The first time, Android asks you to allow installs from spendcalm. After that it usually asks nothing, except on Android 11 and older. **Settings -> About** shows the installed version and checks on demand.

The prompt's "What's new" is the first three `feat`, `fix`, `improve` or `perf` titles of the release, so write them for the person using the app. The native part is in `modules/app-installer/`.

### Layout

- `src/engine/core.ts`: all the money rules, in one class without any storage or screen code; `stats.ts` reads the same data
- `src/db/`: SQLite schema, loading and saving, backups, and the conversion from the first version's data
- `src/state/Store.tsx`: runs an action on a copy of the data, saves the difference, then shows it
- `src/ui/`, `src/sheets/`: the building blocks, charts and forms
- `app/`: screens (expo-router)

The rules are covered by the tests in `__tests__/`.

## License

[MIT](LICENSE). Do what you want with it.
