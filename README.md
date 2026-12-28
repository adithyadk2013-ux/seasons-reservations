# Reservation Voucher System

The offline RESERVATION page as a shared app: same form and A4 voucher, but everyone on the list sees the same bookings, and hosts and editors change them.

| Role | Sees and prints | Adds and edits bookings | Deletes bookings, settings, adds editors and viewers | Appoints hosts |
|---|---|---|---|---|
| Owner | yes | yes | yes | yes |
| Host | yes | yes | yes | |
| Editor | yes | yes | | |
| Viewer | yes | | | |

`web/` is the whole app. `database.rules.json` decides who may do what; Firebase enforces it, not the page.

## Set it up

1. At <https://console.firebase.google.com> create a project named for the business (staff see this name in emails).
2. **Authentication > Get started > Email/Password**: switch it on.
3. **Realtime Database > Create database**, in **locked mode**.
4. In its **Rules** tab, paste the text of `database.rules.json`, change `put-your-email-here` to the owner's email in small letters, and press **Publish**.
5. **Project settings > Your apps > `</>`**: register a web app, and copy the `{ apiKey: ..., databaseURL: ... }` part into `web/setup.js` in place of what is there. Check it has a `databaseURL`; if not, copy the address at the top of the Realtime Database page.
6. On GitHub, **Settings > Pages > Source: GitHub Actions**. Every push to `main` then puts `web/` online.
7. Open the app, press **Create an account** with the owner's email and confirm it. Then add your team: press the logo circle beside **+ New**, then **Add or change people**.

Never put the owner's email in this file or in the rules file here if the repository is public; only in Firebase.

## The testing copy

`web/test/` is a full copy of the app, online at `/test/`. It keeps its data in its own section (`reservationsTest`) with its own people, and its voucher numbers start at 9001. New things are tried there first. Only its `setup.js` differs from the real app.

- Test to real app (logic and design): `sh merge.sh to-real`
- Real app to test (start again from the real one): `sh merge.sh to-test`
- Data: **Settings > Export backup** in the testing copy, then **Settings > Import backup** in the real app. Bookings already there are never replaced; filled-in company settings in the file are taken over.

## Check the rules

    npx firebase-tools emulators:exec --only database --project demo-res "node --test test/rules.test.js"

It needs Java and a `firebase.json` with a database emulator. Without the emulator the checks are skipped.

`web/vendor/firebase.min.js` is the Firebase web library (Apache 2.0), version 12.19.0.
