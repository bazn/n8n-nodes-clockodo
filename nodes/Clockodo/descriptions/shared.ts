import type { IDisplayOptions, INodeCredentialDescription, INodeProperties } from 'n8n-workflow';

import { BUDGET_TYPES, SORT_OPTIONS } from '../constants';

const ID_REGEX = '^[0-9]+$';

export const LOAD_OPTIONS_DESCRIPTION =
	'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>';

interface LocatorOptions {
	displayName: string;
	name: string;
	searchListMethod: string;
	description?: string;
	hint?: string;
	required?: boolean;
	displayOptions?: IDisplayOptions;
}

/** Resource locator for a Clockodo record: pick from a searchable list or enter its numeric ID. */
export function locatorField(options: LocatorOptions): INodeProperties {
	return {
		displayName: options.displayName,
		name: options.name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: options.required,
		description: options.description,
		hint: options.hint,
		displayOptions: options.displayOptions,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: options.searchListMethod, searchable: true },
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: '123',
				validation: [
					{
						type: 'regex',
						properties: { regex: ID_REGEX, errorMessage: 'Not a valid ID (whole number)' },
					},
				],
			},
		],
	};
}

type FieldOptions = Omit<LocatorOptions, 'searchListMethod'> & {
	/** List inactive and completed records too (to read, update or filter), not only bookable ones. */
	all?: boolean;
};

function recordField(searchListMethod: string) {
	return ({ all, ...options }: FieldOptions) =>
		locatorField({
			...options,
			searchListMethod: all ? `${searchListMethod}All` : searchListMethod,
		});
}

export const customerField = recordField('searchCustomers');
/** Projects that are not completed, of the selected customer if one is set (`all` lists every project). */
export const projectField = recordField('searchProjects');
export const subprojectField = recordField('searchSubprojects');
export const serviceField = recordField('searchServices');
export const lumpSumServiceField = recordField('searchLumpSumServices');
export const userField = recordField('searchUsers');
export const teamField = (options: Omit<LocatorOptions, 'searchListMethod'>) =>
	locatorField({ ...options, searchListMethod: 'searchTeams' });

/** Co-worker an entry, clock or absence belongs to; empty means the user of the credential. */
export const ownerUserField = (displayOptions?: IDisplayOptions, name = 'usersId') =>
	userField({
		displayName: 'Co-Worker',
		name,
		hint: 'Empty means the user the credential belongs to',
		displayOptions,
	});

export function returnAllFields(displayOptions: IDisplayOptions): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions,
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: {
				...displayOptions,
				show: { ...displayOptions.show, returnAll: [false] },
			},
		},
	];
}

export function sortField(displayOptions: IDisplayOptions): INodeProperties {
	return {
		displayName: 'Sort',
		name: 'sort',
		type: 'options',
		options: SORT_OPTIONS,
		default: 'name',
		displayOptions,
	};
}

/** Filters shared by the master data lists: active flag and full-text search. */
export const activeFilter: INodeProperties = {
	displayName: 'Active',
	name: 'active',
	type: 'options',
	options: [
		{ name: 'Active Only', value: 'true' },
		{ name: 'Inactive Only', value: 'false' },
	],
	default: 'true',
};

export const searchFilter: INodeProperties = {
	displayName: 'Search',
	name: 'fulltext',
	type: 'string',
	default: '',
	description: 'Full-text search, e.g. in name and number',
};

/** Options of DELETE requests on master data. */
export function deleteOptionsField(
	displayOptions: IDisplayOptions,
	label: string,
): INodeProperties {
	return {
		displayName: 'Options',
		name: 'deleteOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions,
		options: [
			{
				displayName: 'Dry Run',
				name: 'dryRun',
				type: 'boolean',
				default: false,
				description: `Whether to only check if the ${label} could be deleted, without deleting it`,
			},
			{
				displayName: 'Force',
				name: 'force',
				type: 'boolean',
				default: false,
				description: `Whether to delete the ${label} even if time entries refer to it`,
			},
		],
	};
}

/** Flat budget fields of projects and subprojects, combined into Clockodo's `budget` object. */
export const budgetFields: INodeProperties[] = [
	{
		displayName: 'Budget Amount',
		name: 'budgetAmount',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 2 },
		default: 0,
		description: 'Hours or amount of money, depending on the budget type. Requires a budget type.',
	},
	{
		displayName: 'Budget Is Hard',
		name: 'budgetHard',
		type: 'boolean',
		default: false,
		description:
			'Whether the budget is a hard limit (billed as fixed price) instead of a soft estimate',
	},
	{
		displayName: 'Budget Type',
		name: 'budgetType',
		type: 'options',
		options: BUDGET_TYPES,
		default: 'hours',
	},
];

/** Request body as raw JSON, merged over the fields (for attributes the node does not offer). */
export const additionalJsonField: INodeProperties = {
	displayName: 'Additional Fields (JSON)',
	name: 'additionalJson',
	type: 'json',
	default: '{}',
	description:
		'Further API attributes in snake_case as in the Clockodo API reference, e.g. {"bill_service_id": "A-1"}. They override the fields above.',
};

export const authenticationProperty: INodeProperties = {
	displayName: 'Authentication',
	name: 'authentication',
	type: 'options',
	options: [
		{ name: 'API Key', value: 'apiKey' },
		{ name: 'OAuth2', value: 'oAuth2' },
	],
	default: 'apiKey',
};

export const clockodoCredentials: INodeCredentialDescription[] = [
	{ name: 'clockodoApi', required: true, displayOptions: { show: { authentication: ['apiKey'] } } },
	{
		name: 'clockodoOAuth2Api',
		required: true,
		displayOptions: { show: { authentication: ['oAuth2'] } },
	},
];

/** Adds the resource and operations to the display options of every field. */
export function forOperations(
	resource: string,
	operations: string[],
	fields: INodeProperties[],
): INodeProperties[] {
	return fields.map((field) => ({
		...field,
		displayOptions: {
			...field.displayOptions,
			show: { resource: [resource], operation: operations, ...(field.displayOptions?.show ?? {}) },
		},
	}));
}
