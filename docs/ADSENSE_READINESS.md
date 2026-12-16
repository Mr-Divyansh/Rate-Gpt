# AdSense readiness: implementation and publisher-side checklist

Last reviewed: 16 December 2026

This document records source-code changes made for AdSense readiness. It is not a representation that Google has approved Rate-GPT. Approval, ad serving, consent configuration and publisher-account verification are controlled by Google and the publisher account owner.

## Code-level changes in this branch

- Keep the account-provided AdSense publisher tag on the homepage, Mandi Prices and Weather pages, which are the three content pages with reserved initial manual ad-placement positions. Do not load it on contact, privacy, terms, or other utility pages where ads are not planned. Auto ads remain off until placements have been previewed and approved by the publisher.
- Remove unconfigured placeholder ad units from public pages. Do not invent ad-slot IDs or activate display ads until real units have been created in the publisher account.
- Add a data-source and attribution page for the Government of India OGD current mandi-price resource, including the resource ID, dataset title, publisher information, OGD resource URL and Government Open Data License - India link.
- Clarify that AGMARKNET 2.0 is used for selector/directory information, not as a second independent price feed.
- Update source disclosures on the About page, Mandi Prices page, farmer guides and Privacy Policy.
- Add the new data-source page to the Vite multi-page build, footer navigation, sitemap and metadata tests.
- Correct both root and public ads.txt entries to the standard `google.com, pub-<publisher-id>, DIRECT, f08c47fec0942fa0` form. The publisher ID must still be checked against the live AdSense account.
- Correct Privacy Policy wording to match the actual browser-to-Web3Forms contact-form flow.
- Add clearer Google advertising-cookie disclosures and links to Google Ads Settings and the Digital Advertising Alliance choices page.
- Make Microsoft Clarity optional and default-denied. It loads only after a visitor explicitly opts into analytics; its consent mode keeps ad storage denied. This Clarity choice is not a Google AdSense CMP and does not produce a TCF consent string.
- Add an automated source-level readiness check to `npm test`.

## Publisher-side actions still required

These tasks cannot be truthfully completed from repository code alone.

1. **Verify AdSense account ownership and publisher ID.** In AdSense, confirm the publisher ID is exactly `pub-8974289498807134`, and confirm the account lists `rategpt.cv` as the site under review. Do not rely only on the value in this repository.
2. **Verify ads.txt online.** Open `https://rategpt.cv/ads.txt` in a browser and confirm an HTTP 200 response with the exact account-authorised entry. Then check the AdSense Sites/ads.txt status. DNS, Cloudflare caching and deployment can affect the live response.
3. **Configure a Google-certified CMP when required.** Before serving personalised ads to users in the EEA, UK or Switzerland, configure a Google-certified CMP integrated with the IAB Transparency and Consent Framework (TCF) in AdSense Privacy & Messaging or through a supported certified CMP provider. Configure the providers and purposes that the publisher actually uses. The Microsoft Clarity choice implemented by Rate-GPT is not this CMP.
4. **Review privacy messages and regional consent behavior.** Use Google's account UI to review consent-message coverage and verify that the CMP produces valid consent signals for the regions where it is required. Do not enable personalised ads for those regions until this is verified.
5. **Review ad formats and placement in the account.** The initial source setup is manual-placement-only: the publisher tag is present on Home, Mandi Prices and Weather, but no real display ad-slot IDs are configured yet. Keep Auto ads off. Create responsive display units in the publisher account before wiring any manual slots; preview each placement and ensure ads do not cover the mandi finder, weather search, navigation, forms or other controls, and do not create accidental clicks.
6. **Verify production crawler access.** From an external network, test HTTP 200 responses for the homepage, About, Contact, Privacy, Terms, Guides, every guide, Data Sources, `/robots.txt`, `/sitemap.xml` and `/ads.txt`. Verify HTTPS and redirects. Confirm the Google AdSense crawler is not blocked by robots rules, Cloudflare, access policies or deployment protection.
7. **Check the AdSense Sites status and request review.** Only submit from the actual publisher account when the live site and publisher-side requirements are complete. Record the exact status and any review feedback.
8. **Verify traffic quality.** Do not buy traffic, use traffic exchanges, ask people to click ads, click your own ads, run automated ad impressions or use incentives for ad clicks. Monitor invalid-traffic notifications and investigate unusual sources.
9. **Verify age and account identity.** The AdSense account holder must meet Google's age requirements. If the intended publisher is under 18, use Google's parent/guardian account process rather than entering a false date of birth or using another person's identity without their informed participation.
10. **Obtain legal review.** Have an India-qualified professional review the Privacy Policy, Terms, operator details, data-controller/processor descriptions, contact/grievance process and applicable Indian data-protection obligations. This repository review is not legal advice.

## Re-review protocol

After deployment:
- Run the GitHub Actions CI checks on this branch.
- Check the production URLs listed above and verify the actual Cloudflare-served content matches the commit.
- Check both English and Hindi disclosures in a real browser.
- Check the optional Clarity consent choice on a clean browser profile, after accept, after reject, with DNT/GPC signals, and after changing a saved choice.
- Check the AdSense account's own Site status, ads.txt status and any policy messages.
- Do not claim “100% approved” or “AdSense ready” until the account UI reports the site's actual review result.

## Official references

- AdSense site readiness: https://support.google.com/adsense/answer/7299563
- AdSense Program Policies: https://support.google.com/adsense/answer/48182
- AdSense privacy disclosures: https://support.google.com/adsense/answer/1354736
- Google CMP requirements: https://support.google.com/adsense/answer/13554116
- ads.txt setup: https://support.google.com/adsense/answer/12171612
- Government Open Data License - India: https://data.gov.in/Godl
- Microsoft Clarity Consent API v2: https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2
