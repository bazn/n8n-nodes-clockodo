import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ClockodoApi implements ICredentialType {
	name = 'clockodoApi';

	displayName = 'Clockodo API';

	icon = {
		light: 'file:../nodes/Clockodo/clockodo.svg',
		dark: 'file:../nodes/Clockodo/clockodo.dark.svg',
	} as const;

	documentationUrl = 'https://docs.clockodo.com/#section/Clockodo-REST-API/Authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'Email',
			name: 'email',
			type: 'string',
			placeholder: 'name@email.com',
			default: '',
			required: true,
			description: 'Email address of the Clockodo user the API key belongs to',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'API key from "Personal data" in Clockodo. Changing the Clockodo password invalidates the key.',
		},
		{
			displayName: 'Technical Contact Email',
			name: 'contactEmail',
			type: 'string',
			placeholder: 'it@email.com',
			default: '',
			description:
				'Sent to Clockodo in the X-Clockodo-External-Application header as contact for this integration. Empty means the email above.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-ClockodoApiUser': '={{$credentials.email}}',
				'X-ClockodoApiKey': '={{$credentials.apiKey}}',
				'X-Clockodo-External-Application':
					'={{"n8n;" + ($credentials.contactEmail || $credentials.email)}}',
				Accept: 'application/json',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://my.clockodo.com/api',
			url: '/v4/users/me',
		},
	};
}
