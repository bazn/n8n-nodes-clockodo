import type { INodeProperties } from 'n8n-workflow';

import { BILLABLE_FILTER_OPTIONS, BILLABLE_OPTIONS, BILLABLE_UPDATE_OPTIONS } from '../constants';
import {
	additionalJsonField,
	customerField,
	forOperations,
	lumpSumServiceField,
	ownerUserField,
	projectField,
	returnAllFields,
	serviceField,
	subprojectField,
	userField,
} from './shared';

const text: INodeProperties = {
	displayName: 'Description',
	name: 'text',
	type: 'string',
	typeOptions: { rows: 2 },
	default: '',
	description: 'Text of the time entry',
};

// ---------------------------------------------------------------- Clock

const runningEntryId: INodeProperties = {
	displayName: 'Entry ID',
	name: 'entryId',
	type: 'string',
	default: '',
	description:
		'ID of the running time entry. Empty means the entry that is running for the co-worker now.',
};

export const clockDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['clock'] } },
		options: [
			{
				name: 'Change Start Time',
				value: 'changeStart',
				action: 'Change the start time of the running clock',
				description: 'Move the start of the running time entry',
			},
			{
				name: 'Get Running',
				value: 'getRunning',
				action: 'Get the running clock',
				description: 'Get the time entry that is running now, if any',
			},
			{
				name: 'Start',
				value: 'start',
				action: 'Start the clock',
				description: 'Start a new time entry; a running entry is stopped first',
			},
			{
				name: 'Stop',
				value: 'stop',
				action: 'Stop the clock',
				description: 'Stop the running time entry',
			},
		],
		default: 'start',
	},
	...forOperations(
		'clock',
		['start'],
		[
			customerField({ displayName: 'Customer', name: 'customersId', required: true }),
			serviceField({ displayName: 'Service', name: 'servicesId', required: true }),
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [
					{
						displayName: 'Billable',
						name: 'billable',
						type: 'options',
						options: BILLABLE_OPTIONS,
						default: 1,
						description: 'Empty means the default of the project or customer',
					},
					ownerUserField(),
					text,
					projectField({ displayName: 'Project', name: 'projectsId' }),
					{
						displayName: 'Started At',
						name: 'timeSince',
						type: 'dateTime',
						default: '',
						description: 'Start the clock in the past (backdated). Empty means now.',
					},
					subprojectField({ displayName: 'Subproject', name: 'subprojectsId' }),
					additionalJsonField,
				],
			},
		],
	),
	...forOperations('clock', ['stop', 'changeStart'], [runningEntryId]),
	...forOperations(
		'clock',
		['changeStart'],
		[
			{
				displayName: 'New Start Time',
				name: 'timeSince',
				type: 'dateTime',
				required: true,
				default: '',
			},
		],
	),
	...forOperations(
		'clock',
		['getRunning', 'stop', 'changeStart'],
		[
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					ownerUserField(),
					{
						displayName: 'Stopped At',
						name: 'timeUntil',
						type: 'dateTime',
						default: '',
						description: 'End of the stopped entry. Empty means now.',
						displayOptions: { show: { '/operation': ['stop'] } },
					},
				],
			},
		],
	),
];

// ---------------------------------------------------------------- Time entry

const entryId: INodeProperties = {
	displayName: 'Entry ID',
	name: 'entryId',
	type: 'string',
	required: true,
	default: '',
};

export const entryDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['entry'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a time entry' },
			{ name: 'Delete', value: 'delete', action: 'Delete a time entry' },
			{ name: 'Get', value: 'get', action: 'Get a time entry' },
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many time entries',
				description: 'List the time entries of a period',
			},
			{ name: 'Update', value: 'update', action: 'Update a time entry' },
		],
		default: 'create',
	},
	...forOperations('entry', ['get', 'update', 'delete'], [entryId]),
	...forOperations(
		'entry',
		['create'],
		[
			{
				displayName: 'Entry Type',
				name: 'entryType',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Time', value: 'time', description: 'Worked time from a start to an end' },
					{
						name: 'Lump Sum Value',
						value: 'lumpsumValue',
						description: 'A fixed amount of money for a service',
					},
					{
						name: 'Lump Sum Service',
						value: 'lumpsumService',
						description: 'A quantity of a lump sum service (price per unit)',
					},
				],
				default: 'time',
			},
			customerField({ displayName: 'Customer', name: 'customersId', required: true }),
			{
				...serviceField({ displayName: 'Service', name: 'servicesId', required: true }),
				displayOptions: { show: { entryType: ['time', 'lumpsumValue'] } },
			},
			{
				...lumpSumServiceField({
					displayName: 'Lump Sum Service',
					name: 'lumpsumServicesId',
					required: true,
				}),
				displayOptions: { show: { entryType: ['lumpsumService'] } },
			},
			{
				displayName: 'Quantity',
				name: 'lumpsumServicesAmount',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 2 },
				required: true,
				default: 1,
				displayOptions: { show: { entryType: ['lumpsumService'] } },
			},
			{
				displayName: 'Amount',
				name: 'lumpsum',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 2 },
				required: true,
				default: 0,
				description: 'Lump sum in the currency of the Clockodo account',
				displayOptions: { show: { entryType: ['lumpsumValue'] } },
			},
			{
				displayName: 'Start',
				name: 'timeSince',
				type: 'dateTime',
				required: true,
				default: '',
				displayOptions: { show: { entryType: ['time'] } },
			},
			{
				displayName: 'End',
				name: 'timeUntil',
				type: 'dateTime',
				required: true,
				default: '',
				displayOptions: { show: { entryType: ['time'] } },
			},
			{
				displayName: 'Date',
				name: 'timeSince',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'Date (and time) the lump sum is booked on',
				displayOptions: { show: { entryType: ['lumpsumValue', 'lumpsumService'] } },
			},
			{
				displayName: 'Billable',
				name: 'billable',
				type: 'options',
				options: BILLABLE_OPTIONS,
				default: 1,
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [
					ownerUserField(),
					text,
					{
						displayName: 'Hourly Rate',
						name: 'hourlyRate',
						type: 'number',
						typeOptions: { numberPrecision: 2 },
						default: 0,
						description: 'Overrides the hourly rate of the entry (needs the right to edit rates)',
					},
					projectField({ displayName: 'Project', name: 'projectsId' }),
					subprojectField({ displayName: 'Subproject', name: 'subprojectsId' }),
					additionalJsonField,
				],
			},
		],
	),
	...forOperations(
		'entry',
		['update'],
		[
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [
					{
						displayName: 'Amount',
						name: 'lumpsum',
						type: 'number',
						typeOptions: { numberPrecision: 2 },
						default: 0,
						description: 'Lump sum of a lump sum value entry',
					},
					{
						displayName: 'Billable',
						name: 'billable',
						type: 'options',
						options: BILLABLE_UPDATE_OPTIONS,
						default: 1,
					},
					ownerUserField(),
					customerField({ displayName: 'Customer', name: 'customersId' }),
					text,
					{ displayName: 'End', name: 'timeUntil', type: 'dateTime', default: '' },
					{
						displayName: 'Hourly Rate',
						name: 'hourlyRate',
						type: 'number',
						typeOptions: { numberPrecision: 2 },
						default: 0,
					},
					lumpSumServiceField({ displayName: 'Lump Sum Service', name: 'lumpsumServicesId' }),
					projectField({ displayName: 'Project', name: 'projectsId' }),
					{
						displayName: 'Quantity',
						name: 'lumpsumServicesAmount',
						type: 'number',
						typeOptions: { numberPrecision: 2 },
						default: 1,
						description: 'Quantity of a lump sum service entry',
					},
					serviceField({ displayName: 'Service', name: 'servicesId' }),
					{ displayName: 'Start', name: 'timeSince', type: 'dateTime', default: '' },
					subprojectField({ displayName: 'Subproject', name: 'subprojectsId' }),
					additionalJsonField,
				],
			},
		],
	),
	...forOperations(
		'entry',
		['getAll'],
		[
			{
				displayName: 'From',
				name: 'timeSince',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'Entries that end after this time',
			},
			{
				displayName: 'To',
				name: 'timeUntil',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'Entries that start before this time',
			},
			...returnAllFields({}),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [
					{
						displayName: 'Billable',
						name: 'billable',
						type: 'options',
						options: BILLABLE_FILTER_OPTIONS,
						default: 1,
					},
					userField({
						displayName: 'Co-Worker',
						name: 'usersId',
						description: 'Only entries of this co-worker',
						all: true,
					}),
					customerField({ displayName: 'Customer', name: 'customersId', all: true }),
					{
						displayName: 'Description Contains',
						name: 'text',
						type: 'string',
						default: '',
					},
					lumpSumServiceField({
						displayName: 'Lump Sum Service',
						name: 'lumpsumServicesId',
						all: true,
					}),
					projectField({ displayName: 'Project', name: 'projectsId', all: true }),
					serviceField({ displayName: 'Service', name: 'servicesId', all: true }),
					subprojectField({ displayName: 'Subproject', name: 'subprojectsId', all: true }),
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Include Names',
						name: 'enhancedList',
						type: 'boolean',
						default: false,
						description:
							'Whether to add the names of customer, project, service and co-worker, and the revenue, to each entry. Clockodo allows only 300 such requests per 15 minutes.',
					},
				],
			},
		],
	),
];
