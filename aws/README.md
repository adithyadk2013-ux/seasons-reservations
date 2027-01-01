# The app on AWS

> Not in use. These files were made when the new app was in `web/test/`. It is now in `web/`, and the previous app is in `web/old/`, so `build.py` and `pages.mjs` must be changed before anyone uses them.

The same app files as on GitHub Pages, without Firebase. `template.yaml` creates everything in one go.

| Part | What it does |
| --- | --- |
| `template.yaml` | Uploaded once in CloudFormation, region Mumbai (ap-south-1) |
| `pages-only.yaml` | The smaller choice: only the pages on AWS, sign-in and data stay in Firebase. Uses `server/pages.mjs` and nothing else of the server |
| `server/` | The program: serves the pages, checks every change against `database.rules.json`, saves it in DynamoDB |
| `client.js` | Takes the place of `vendor/firebase.min.js`, with the same functions |
| `copy.html` | The owner's page to bring in the data from Firebase (Export JSON) |
| `build.py` | Puts the program and the pages in one zip. The Updater on AWS runs it for each new commit on `main`, looking every 5 minutes |
| `site.json` | `real: false` serves only the testing copy; `true` also serves the real app |
| `test/rules-compare.mjs` | Asks the real Firebase emulator and our own rules the same questions |

## First time
1. AWS console, region **Asia Pacific (Mumbai)**, CloudFormation > Create stack > With new resources > Upload a template file.
2. Name `seasons-ops`, type the owner's email, leave the rest, tick the box about IAM, create. It takes about 5 minutes.
3. Outputs tab: `A1OpenTheApp` and `A2CopyTheData`.

## The web address
1. Update the stack with the existing template and type the address in `WebAddress`. The stack then waits.
2. Certificate Manager (Mumbai) shows a CNAME name and value. Add them where the domain's DNS is kept.
3. When the stack is ready, add a second CNAME: the address, pointing to the output `A3PointTheAddressTo`.

## Good to know
- Data, people and copies stay when the stack is deleted. The table can be put back to any second of the last 35 days (DynamoDB > Backups).
- Cognito sends at most about 50 emails a day until Amazon SES is connected.
- An open page looks for changes every 3 seconds, every 30 seconds when it is in the background.
