import type { ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

export class DynamoiOAuth2Api implements ICredentialType {
	name = 'dynamoiOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Dynamoi OAuth2 API';

	icon = {
		light: 'file:../nodes/Dynamoi/dynamoi.svg',
		dark: 'file:../nodes/Dynamoi/dynamoi.dark.svg',
	} as const;

	documentationUrl = 'https://github.com/getDynamoi/n8n-nodes-dynamoi#credentials';

	// Register with PKCE using the REST resource discovery document.
	properties: INodeProperties[] = [
		{
			displayName: 'Use Dynamic Client Registration',
			name: 'useDynamicClientRegistration',
			type: 'hidden',
			default: true,
		},
		{
			displayName: 'Server URL',
			name: 'serverUrl',
			type: 'hidden',
			default: 'https://dynamoi.com/api/v1/smart-links',
		},
	];

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://dynamoi.com/api/v1',
			url: '/artists',
			method: 'GET',
			headers: { Accept: 'application/json' },
		},
	};
}
