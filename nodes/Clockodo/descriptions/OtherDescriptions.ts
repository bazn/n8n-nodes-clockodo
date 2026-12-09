import type { INodeProperties } from 'n8n-workflow';

// ---------------------------------------------------------------- API request

export const apiRequestDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['apiRequest'] } },
		options: [
			{
				name: 'Send',
				value: 'send',
				action: 'Send an API request',
				description: 'Call any Clockodo endpoint with the node credential',
			},
		],
		default: 'send',
	},
	{
		displayName: 'Method',
		name: 'method',
		type: 'options',
		options: ['DELETE', 'GET', 'POST', 'PUT'].map((method) => ({ name: method, value: method })),
		default: 'GET',
		displayOptions: { show: { resource: ['apiRequest'] } },
	},
	{
		displayName: 'Endpoint',
		name: 'endpoint',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'v2/holidaysQuota',
		description: 'Path below https://my.clockodo.com/api, including the API version',
		displayOptions: { show: { resource: ['apiRequest'] } },
	},
	{
		displayName: 'Query Parameters (JSON)',
		name: 'query',
		type: 'json',
		default: '{}',
		description:
			'Nested objects and arrays become Clockodo filters, e.g. {"filter": {"users_id": 5}}',
		displayOptions: { show: { resource: ['apiRequest'] } },
	},
	{
		displayName: 'Body (JSON)',
		name: 'body',
		type: 'json',
		default: '',
		displayOptions: { show: { resource: ['apiRequest'], method: ['POST', 'PUT', 'DELETE'] } },
	},
	{
		displayName: 'Split Into Items',
		name: 'splitKey',
		type: 'string',
		default: 'data',
		description:
			'Name of the response field whose array becomes one item per entry, e.g. "data" or "entries". Empty returns the response as one item.',
		displayOptions: { show: { resource: ['apiRequest'] } },
	},
];
