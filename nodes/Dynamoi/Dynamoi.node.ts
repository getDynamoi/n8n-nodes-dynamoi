import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchResult,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { dynamoiProperties } from './descriptions';
import { list, request, resourceId, refreshCatalog, spotifyUrl } from './GenericFunctions';

const LIST_KEYS: Record<string, string> = {
	'artist.list': 'artists',
	'campaign.list': 'campaigns',
	'smartLink.list': 'smartLinks',
};

const SUBTITLES: Record<string, string> = {
	'smartLink.createFromRelease': 'Smart Link: Create From Release',
	'smartLink.createForArtist': 'Smart Link: Create or Refresh',
	'smartLink.get': 'Smart Link: Get',
	'smartLink.list': 'Smart Link: Get Many',
	'smartLink.updateDescription': 'Smart Link: Update Description',
	'artist.list': 'Artist: Get Many',
	'analytics.getArtist': 'Analytics: Get for Artist',
	'analytics.getAudience': 'Analytics: Get Audience',
	'campaign.get': 'Campaign: Get',
	'campaign.list': 'Campaign: Get Many',
};

function locatorValue(context: IExecuteFunctions, name: string, index: number): string {
	return context.getNodeParameter(name, index, '', { extractValue: true }) as string;
}

function artistOf(context: IExecuteFunctions, index: number): string {
	return locatorValue(context, 'artistId', index);
}

function dateRangeOf(
	context: IExecuteFunctions,
	options: IDataObject,
	index: number,
): IDataObject | undefined {
	const start = options.startDate as string | undefined;
	const end = options.endDate as string | undefined;
	if (!start && !end) return undefined;
	if (!start || !end) {
		throw new NodeOperationError(context.getNode(), 'Set both a start date and an end date', {
			itemIndex: index,
		});
	}
	return { start: start.slice(0, 10), end: end.slice(0, 10) };
}

async function executeOperation(
	context: IExecuteFunctions,
	resource: string,
	operation: string,
	index: number,
): Promise<IDataObject[]> {
	const param = (name: string, fallback: unknown = '') =>
		context.getNodeParameter(name, index, fallback);
	const options = param('options', {}) as IDataObject;
	const filters = param('filters', {}) as IDataObject;
	const key = resource + '.' + operation;
	const artist = () => '/artists/' + resourceId(context, artistOf(context, index));
	const link = () =>
		'/smart-links/' + resourceId(context, locatorValue(context, 'playLinkId', index));
	const limit = () => (param('returnAll', false) ? Infinity : Number(param('limit', 50)));
	const dates = () => ({
		...dateRangeOf(context, options, index),
		...(options.granularity ? { granularity: options.granularity } : {}),
	});
	const analytics = () =>
		options.includeAnalytics === true ? { includeAnalytics: 'true', ...dates() } : {};
	switch (key) {
		case 'artist.list':
			return list(context, { path: '/artist-profiles' }, LIST_KEYS[key], limit());
		case 'smartLink.list':
			return list(
				context,
				{
					path: artist() + '/smart-links/search',
					query: {
						...(filters.query ? { query: filters.query } : {}),
						...(filters.publishState ? { publishState: filters.publishState } : {}),
					},
				},
				LIST_KEYS[key],
				limit(),
			);
		case 'campaign.list':
			return list(
				context,
				{
					path: artist() + '/campaigns',
					query: {
						...(filters.campaignType ? { campaignType: filters.campaignType } : {}),
						...(filters.status ? { status: filters.status } : {}),
					},
				},
				LIST_KEYS[key],
				limit(),
			);
		case 'smartLink.createFromRelease':
			return [
				await request(context, {
					path: artist() + '/spotify-release',
					body: {
						spotifyUrl: spotifyUrl(String(param('spotifyUrl'))),
						...(options.customDescription ? { customDescription: options.customDescription } : {}),
					},
				}),
			];
		case 'smartLink.createForArtist':
			return [await refreshCatalog(context, String(param('spotifyArtistUrl')), options.artistId)];
		case 'smartLink.get':
			return [
				await request(context, {
					path: link(),
					query: {
						...analytics(),
						...(options.includeAnalytics && options.includeBreakdowns
							? { includeBreakdowns: 'true' }
							: {}),
					},
				}),
			];
		case 'smartLink.updateDescription':
			return [
				await request(context, {
					path: link() + '/description',
					body: { customDescription: String(param('customDescription') || '') || null },
				}),
			];
		case 'analytics.getArtist':
			return [await request(context, { path: artist() + '/analytics', query: dates() })];
		case 'analytics.getAudience':
			return [
				await request(context, {
					path: artist() + '/audience',
					query: { range: String(param('range', '30d')) },
				}),
			];
		case 'campaign.get':
			return [
				await request(context, {
					path: '/campaigns/' + resourceId(context, locatorValue(context, 'campaignId', index)),
					query: analytics(),
				}),
			];
		default:
			throw new NodeOperationError(context.getNode(), 'Unsupported operation ' + key, {
				itemIndex: index,
			});
	}
}

export class Dynamoi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Dynamoi',
		name: 'dynamoi',
		icon: { light: 'file:dynamoi.svg', dark: 'file:dynamoi.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: `={{ (${JSON.stringify(SUBTITLES)})[$parameter["resource"] + "." + $parameter["operation"]] }}`,
		description: 'Create Smart Links and read artist, audience and campaign results from Dynamoi',
		defaults: { name: 'Dynamoi' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'dynamoiOAuth2Api', required: true }],
		properties: dynamoiProperties,
	};

	methods = {
		listSearch: {
			async searchArtists(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const page = await request(this, {
					path: '/artist-profiles',
					query: { ...(paginationToken ? { cursor: paginationToken } : {}) },
				});
				const needle = filter?.toLowerCase();
				const results = ((page.artists as IDataObject[] | undefined) ?? [])
					.map((artist) => ({
						name: String(artist.name ?? artist.artistName ?? artist.id),
						value: String(artist.id ?? artist.artistId),
					}))
					.filter((artist) => !needle || artist.name.toLowerCase().includes(needle));
				return { results, paginationToken: page.nextCursor as string | undefined };
			},

			async searchSmartLinks(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const artistId = this.getCurrentNodeParameter('artistId', { extractValue: true }) as string;
				if (!artistId) return { results: [] };
				const page = await request(this, {
					path: '/artists/' + resourceId(this, artistId) + '/smart-links/search',
					query: {
						...(filter ? { query: filter } : {}),
						...(paginationToken ? { cursor: paginationToken } : {}),
					},
				});
				const results = ((page.smartLinks as IDataObject[] | undefined) ?? []).map((link) => ({
					name: String(link.releaseTitle ?? link.id),
					value: String(link.id),
				}));
				return { results, paginationToken: page.nextCursor as string | undefined };
			},

			async searchCampaigns(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const artistId = this.getCurrentNodeParameter('artistId', { extractValue: true }) as string;
				if (!artistId) return { results: [] };
				const needle = filter?.toLowerCase();
				const page = await request(this, {
					path: '/artists/' + resourceId(this, artistId) + '/campaigns',
					query: { ...(paginationToken ? { cursor: paginationToken } : {}) },
				});
				const results = ((page.campaigns as IDataObject[] | undefined) ?? [])
					.map((campaign) => ({
						name: `${String(campaign.contentTitle ?? campaign.id)} (${String(campaign.status ?? '')})`,
						value: String(campaign.id),
					}))
					.filter((campaign) => !needle || campaign.name.toLowerCase().includes(needle));
				return { results, paginationToken: page.nextCursor as string | undefined };
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				const rows = await executeOperation(this, resource, operation, i);
				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(rows), {
						itemData: { item: i },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeApiError || error instanceof NodeOperationError) {
					// Keep Dynamoi's own message and description instead of nesting another error.
					throw new NodeOperationError(this.getNode(), error.message, {
						itemIndex: i,
						description: error.description ?? undefined,
					});
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
