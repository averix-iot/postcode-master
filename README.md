# Averix Postcode Master

1. Create a separate public GitHub repository named `postcode-master` under your organisation/account, with default branch `main`.
2. Create these files using GitHub **Add file > Create new file** (type the entire path): `site/index.html`, `scripts/sync.py`, `.github/workflows/deploy.yml`. Copy the respective file contents and commit. Or extract the ZIP and push the complete directory contents with Git, including the hidden `.github` directory.
3. Settings > Pages > Build and deployment > Source > GitHub Actions. Then Actions > Publish postcode directory > Run workflow > main. If prompted, enable Actions or approve deployment.
4. Open the URL displayed under Settings > Pages after a successful deployment. Expected URL under `averix-iot`: `https://averix-iot.github.io/postcode-master/`.
5. JSON endpoints are `postcodes.json` (array of state, city, postcode) and `metadata.json`. Weekly Monday 02:23 UTC (10:23 MYT) scheduled sync, also manual or on pushes to main. GitHub may delay schedules or disable them on inactive public repositories after 60 days. The workflow fetches the official CSV, not the rate-limited REST endpoint. It does not modify the existing IGR app. A failed build will not deploy a replacement.

Source: MCMC via https://data.gov.my/data-catalogue/poskod, CC BY 4.0. Converted to JSON, deduplicated, sorted and postcode padded to 5 digits. Postal city is not an approved freight tariff boundary. Test source retrieval and deployment using the Actions log. Local fixture tests do not establish successful live retrieval. No deployment has been performed.
