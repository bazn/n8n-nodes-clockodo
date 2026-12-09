import type { ICredentialType, INodeProperties } from 'n8n-workflow';

/** Scopes needed for every resource of the node. A `write` scope also grants read access. */
const DEFAULT_SCOPES = [
	'absences:write',
	'clock:write',
	'customers:write',
	'entries:write',
	'lumpSumServices:write',
	'projects:write',
	'services:write',
	'subprojects:write',
	'teams:write',
	'userReports:read',
	'users:write',
	'workTimes:read',
].join(' ');

export class ClockodoOAuth2Api implements ICredentialType {
	name = 'clockodoOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Clockodo OAuth2 API';

	icon = {
		light: 'file:../nodes/Clockodo/clockodo.svg',
		dark: 'file:../nodes/Clockodo/clockodo.dark.svg',
	} as const;

	documentationUrl = 'https://docs.clockodo.com/#section/Clockodo-REST-API/Authentication';

	properties: INodeProperties[] = [
		{
			// Clockodo only accepts the authorization code flow with S256 PKCE
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'pkce',
		},
		{
			displayName: 'Authorization URL',
			name: 'authUrl',
			type: 'hidden',
			default: 'https://my.clockodo.com/oauth/authorize',
		},
		{
			displayName: 'Access Token URL',
			name: 'accessTokenUrl',
			type: 'hidden',
			default: 'https://my.clockodo.com/token',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'string',
			default: DEFAULT_SCOPES,
			description:
				'Space-separated scopes requested from Clockodo, e.g. "entries:write customers:read". "full_access" grants every endpoint.',
		},
		{
			displayName: 'Auth URI Query Parameters',
			name: 'authQueryParameters',
			type: 'hidden',
			default: '',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'body',
		},
	];
}
