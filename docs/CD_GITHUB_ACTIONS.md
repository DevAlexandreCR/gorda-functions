# Deploy Gorda Functions from GitHub Actions

A green push to `master` deploys first-generation Cloud Functions on Node.js 22
to Firebase project `gorda-driver`. The workflow installs dependencies and
writes the production dotenv file. Firebase CLI runs the lint and build
predeploy hooks defined in `firebase.json` before deploying.

## Configure Google Cloud and GitHub

Create the `gorda-cd` service account in Google Cloud project `gorda-driver`.
Grant `roles/cloudfunctions.developer` and
`roles/serviceusage.serviceUsageConsumer` on the project. Grant
`roles/firebasedatabase.viewer` so Firebase can look up the Realtime Database
instance used by triggers. Grant `roles/iam.serviceAccountUser` on the Functions
runtime service account `gorda-driver@appspot.gserviceaccount.com`.
If this account is shared with the Admin workflow, it also needs
`roles/firebasehosting.admin` for Hosting. Verify the principal and resource
named in any first-deploy permissions error before adding an IAM binding.

In GitHub, create the `production` environment and restrict it to the
`master` branch. Require the `CI / test` check in branch protection.

| Environment secret | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Complete, unencoded JSON key for `gorda-cd` |
| `FUNCTIONS_ENV_PRODUCTION` | Multiline contents of the production `.env`, following `.env.example` |

Keep server-to-server credentials consistent with the API when rotating them.
Deploy the API staff authorization endpoint before enabling the protected
Firebase Auth account-management routes. The Admin client sends its signed-in
user's Firebase ID token, and the API checks which account that user can manage.
To rotate the Google Cloud key, replace the environment secret in Functions
and Admin if shared. Verify the next runs and revoke the old key. The workflow
deletes the runner copies of the dotenv and JSON key after deployment.

## Remove a deployed function

The workflow runs without `--force`. If a push removes an export that
is still deployed, Firebase CLI stops and reports that it requires an explicit
deletion. Review the function and region, then delete the specific
function in a separate operator action.

```bash
npx --yes firebase-tools@15.37.0 functions:delete <function-name> --region <region> --project gorda-driver
```

Re-run the failed deployment after the deliberate removal.

## Roll back or redeploy

Open **Actions → Deploy → Run workflow**, select `master` and enter a
previously verified 40-character SHA that uses Node.js 22. A blank SHA deploys
the current `master` commit. The run uses the current production environment
secret.

Google Cloud retired Node.js 20 for first-generation Functions. To restore
application behavior from an older revision, create a revert commit that
retains Node.js 22 in `firebase.json`, `package.json` and `package-lock.json`.
Merge the revert through CI and deploy its new SHA.
