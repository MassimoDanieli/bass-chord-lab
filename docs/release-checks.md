# Release and data checks

Run `npm run build` with Node 22. It runs the audio and song tests and validates the policy against `public/`. Cloudflare Workers Builds publishes main. After a push the separate GitHub job allows time for Cloudflare to finish publication.

The picker accepts selections of up to 32 MiB in total for local processing. Split larger batches. Text, ChordPro, MusicXML, iReal and songbook imports must yield titled songs with one or more bars and text chord names. The reader retains the Italian field aliases. Browser storage and exported backups contain local songs. Keep a separate backup before changing browser profiles.

## Verifying production

Run `node scripts/release-policy.mjs --live` on the current main checkout. The production monitor runs daily and can also be started manually. Check workflow results in Actions. A failed post-deploy check requires a release decision and does not roll back a site automatically.

The one-year Strict-Transport-Security header applies to the current host only. It has no preload or subdomain directive. Keep HTTPS and the certificate working even after reverting the application. If HSTS itself has to be retired, serve `max-age=0` over valid HTTPS on that host and update the matching policy check. Removing the header alone does not clear the browser's existing decision.

To recover from a release regression, compare the deployed revision with the tested commit, revert the application change in a pull request and repeat the checks. Preserve the approved response policy when reverting unrelated changes.
