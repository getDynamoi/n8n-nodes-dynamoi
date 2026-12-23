import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions;
export type RestRequest = { path: string; query?: IDataObject; body?: IDataObject };

export function resourceId(context: Context, value: unknown): string {
	if (typeof value !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) {
		throw new NodeOperationError(context.getNode(), 'Select a Dynamoi resource or enter its ID');
	}
	return value;
}

export async function request(
	context: Context,
	{ path, query, body }: RestRequest,
): Promise<IDataObject> {
	try {
		return await context.helpers.httpRequestWithAuthentication.call(context, 'dynamoiOAuth2Api', {
			url: 'https://dynamoi.com/api/v1' + path,
			method: body ? 'PUT' : 'GET',
			json: true,
			headers: { Accept: 'application/json' },
			...(query ? { qs: query } : {}),
			...(body ? { body } : {}),
		});
	} catch (error) {
		const apiError = new NodeApiError(context.getNode(), error as JsonObject);
		if (apiError.httpCode === '401')
			throw new NodeOperationError(
				context.getNode(),
				'Create and connect a new Dynamoi OAuth2 API credential for REST, then select it in this workflow',
			);
		if (apiError.httpCode === '404' && path.endsWith('/spotify-release'))
			throw new NodeOperationError(
				context.getNode(),
				'Check the artist and Spotify URL. If the release is missing, add it at https://dynamoi.com/dashboard and retry once it appears in the catalog.',
			);
		throw apiError;
	}
}

export async function list(
	context: Context,
	options: RestRequest,
	key: string,
	limit = Infinity,
): Promise<IDataObject[]> {
	const rows: IDataObject[] = [];
	const seen = new Set<string>();
	let cursor: string | undefined;
	do {
		const page = await request(context, {
			...options,
			query: { ...options.query, ...(cursor ? { cursor } : {}) },
		});
		const items = page[key];
		if (!Array.isArray(items))
			throw new NodeOperationError(context.getNode(), 'Dynamoi returned an invalid list');
		rows.push(...(items as IDataObject[]));
		cursor = page.nextCursor as string | undefined;
		if (cursor && seen.has(cursor))
			throw new NodeOperationError(context.getNode(), 'Dynamoi repeated a page cursor');
		if (cursor) seen.add(cursor);
	} while (cursor && rows.length < limit);
	return rows.slice(0, limit);
}

export function spotifyUrl(input: string): string {
	return input
		.trim()
		.replace(/^spotify:(artist|track|album):([0-9a-zA-Z]{22})$/, 'https://open.spotify.com/$1/$2');
}

export async function refreshCatalog(
	context: Context,
	url: string,
	selected: unknown,
): Promise<IDataObject> {
	const spotifyArtistUrl = spotifyUrl(url);
	const spotifyId =
		/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?artist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/.exec(
			spotifyArtistUrl,
		)?.[1];
	if (!spotifyId) throw new NodeOperationError(context.getNode(), 'Enter a Spotify artist URL');
	let artistId = selected ? resourceId(context, selected) : undefined;
	if (!artistId) {
		const matches = (await list(context, { path: '/artists' }, 'artists')).filter(
			(artist) => artist.spotifyArtistId === spotifyId,
		);
		if (matches.length === 0)
			throw new NodeOperationError(
				context.getNode(),
				'Connect this Spotify artist at https://dynamoi.com/dashboard and retry once the catalog is available.',
			);
		if (matches.length > 1)
			throw new NodeOperationError(
				context.getNode(),
				'Multiple artists match this Spotify profile. Set Artist ID in Options.',
			);
		artistId = resourceId(context, matches[0].id);
	}
	const path = '/artists/' + artistId;
	const smartLinks: IDataObject[] = [],
		pending: IDataObject[] = [],
		heldReleaseIds: string[] = [];
	const seen = new Set<string>();
	let cursor: string | undefined;
	do {
		const page = await request(context, {
			path: path + '/releases',
			query: cursor ? { cursor } : {},
		});
		const releaseIds = (page.releases as IDataObject[]).map((row) => resourceId(context, row.id));
		const result = await request(context, {
			path: path + '/spotify-catalog',
			body: { spotifyArtistUrl, releaseIds, ...(cursor ? { cursor } : {}) },
		});
		for (const link of result.smartLinks as IDataObject[]) {
			if (link.isPublic === true && link.publicUrl) smartLinks.push(link);
			else pending.push(link);
		}
		heldReleaseIds.push(...(result.heldReleaseIds as string[]));
		cursor = result.nextCursor as string | undefined;
		if (cursor && seen.has(cursor))
			throw new NodeOperationError(context.getNode(), 'Dynamoi repeated the catalog cursor');
		if (cursor) seen.add(cursor);
	} while (cursor);
	return { artistId, spotifyArtistUrl, smartLinks, pending, heldReleaseIds };
}
