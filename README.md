# n8n-nodes-dynamoi

**Producing AI music? Promote it free with Dynamoi.**

Free Smart Links, analytics and AI video creatives for every release, on any distributor. Real ad campaigns when you're ready, aimed at the streams that pay royalties.

This is the official [Dynamoi](https://dynamoi.com) community node for [n8n](https://n8n.io). It lets a workflow create Smart Links from Spotify releases and read your artist, audience and campaign results, so new music gets a link and results reach your team without manual work.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Example workflows](#example-workflows) · [Use with an AI agent](#use-with-an-ai-agent) · [Support](#support)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) and install the package `n8n-nodes-dynamoi`.

## Credentials

The node signs in with OAuth2. There is no API key to copy.

1. Add a **Dynamoi OAuth2 API** credential.
2. Select **Connect**. Dynamoi opens in a browser tab.
3. Sign in to your Dynamoi account. Check the permissions before approving. Stop if the consent page requests more than read access, Smart Link edits and offline access. n8n shows "Account connected".

n8n registers itself with Dynamoi automatically (OAuth dynamic client registration with PKCE), so there is nothing to configure on either side. You need a Dynamoi account and at least one artist in it.

n8n Cloud and self-hosted instances served over HTTPS or on localhost can connect. Dynamoi rejects plain-HTTP callbacks on other hosts. Check that the return address on the consent screen belongs to your n8n instance before approving.

The node requests read access and permission to write Smart Links. It can read campaign delivery and aggregate audience reports. It cannot launch a campaign, change a budget or start checkout.

**Upgrading from 0.1.1** — Create a new Dynamoi OAuth2 API credential, connect it, and select it in each workflow. The previous connection cannot authorize REST requests. Keep the old credential until you verify your workflows. To roll back, reinstall 0.1.1 and select the original credential.

The connection stays active for up to seven days of inactivity. If no workflow uses the credential for 7 days, select **Reconnect**.

To revoke access, disconnect the credential in n8n or remove the connection in your Dynamoi account settings.

## Operations

| Resource | Operation | What it does |
| --- | --- | --- |
| Smart Link | Create From Spotify Release | Finds an indexed album or the parent album of an indexed track. Returns the existing Smart Link or creates it. |
| Smart Link | Create or Refresh for Spotify Artist | Matches an existing connected artist. Creates missing links for each page of indexed releases and returns live links in `smartLinks`. Other links appear in `pending`, with ineligible releases in `heldReleaseIds`. |
| Smart Link | Get | Gets one Smart Link. Optionally includes its analytics for a date range. |
| Smart Link | Get Many | Lists an artist's Smart Links, with optional search and published filters. |
| Smart Link | Update Description | Sets or clears the description on a Smart Link. Changes the public Smart Link page. |
| Artist | Get Many | Lists the artists you can access. |
| Analytics | Get for Artist | Gets clicks and impressions across an artist's campaigns, by day or in total. |
| Analytics | Get Audience | Gets fans by country and by streaming service for the last 7, 30 or 90 days. |
| Campaign | Get | Gets one campaign, optionally with its analytics. |
| Campaign | Get Many | Lists an artist's campaigns, filtered by type and status. |

Every list operation has **Return All** and **Limit**. Errors from Dynamoi appear as normal n8n node errors, and **Continue On Fail** works as usual.

## Example workflows

Import any of these from [`templates/`](./templates) with **Import from File** in the n8n editor, or paste the JSON onto the canvas.

| Template | What it does |
| --- | --- |
| [New Spotify releases to Smart Links](./templates/daily-new-release-smart-link.json) | Every morning, checks your indexed releases for missing Smart Links and posts each new one to Discord once. |
| [Daily results digest](./templates/daily-results-digest.json) | Every morning, collects Smart Link, campaign and click totals for the last seven days and posts them to Slack, with an optional Google Sheets log. |
| [AI agent with Dynamoi tools](./templates/ai-agent-dynamoi-tools.json) | A chat agent that can find your artists, create Smart Links and answer questions about your results. |

## Use with an AI agent

The node can be used as a tool by n8n's AI Agent. Add it from the agent's **Tool** input as **Dynamoi Tool**, choose a resource and operation, and let the model fill in fields such as the artist and the Spotify URL (use **From AI** next to a field). Use the Get Many operation of the Artist resource as a tool so the model can find artist IDs. The agent template above shows a ready-made set.

## Compatibility

The node uses [Dynamoi REST v1](https://dynamoi.com/api/v1/openapi.json) and has no runtime dependencies. Connect the Spotify artist in the [Dynamoi dashboard](https://dynamoi.com/dashboard) before running the catalog operation. If a release is missing there, add it in Dynamoi and rerun the workflow once it appears. Leave Artist ID empty to match a single connected Spotify profile automatically. It leaves unpublished links alone. Only share a URL when the link is public. If a request is interrupted or rate limited, wait before retrying the catalog. Each page confirms the release IDs from the preceding read and existing links are reused.

## Support

Questions or problems: [support@dynamoi.com](mailto:support@dynamoi.com) or [open an issue](https://github.com/getDynamoi/n8n-nodes-dynamoi/issues).

## Development

```sh
npm ci
npm run lint
npm run build
npm run dev   # starts a local n8n with the node loaded
```

Releases: `npm run release` bumps the version, tags it and pushes. The tag starts the Publish workflow, which publishes to npm with provenance through npm Trusted Publishing.

## License

[MIT](./LICENSE)
