import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

import { CUSTOMER_COLORS } from '../constants';
import {
	activeFilter,
	additionalJsonField,
	budgetFields,
	customerField,
	deleteOptionsField,
	forOperations,
	lumpSumServiceField,
	projectField,
	returnAllFields,
	searchFilter,
	serviceField,
	sortField,
	subprojectField,
} from './shared';

/** Create, Delete, Get, Get Many and Update, plus extra operations, for a master data resource. */
function operationField(
	resource: string,
	label: string,
	extra: INodePropertyOptions[] = [],
): INodeProperties {
	const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
	return {
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [resource] } },
		options: [
			{ name: 'Create', value: 'create', action: `Create ${article} ${label}` },
			{ name: 'Delete', value: 'delete', action: `Delete ${article} ${label}` },
			{ name: 'Get', value: 'get', action: `Get ${article} ${label}` },
			{ name: 'Get Many', value: 'getAll', action: `Get many ${label}s` },
			{ name: 'Update', value: 'update', action: `Update ${article} ${label}` },
			...extra,
		].sort((left, right) => left.name.localeCompare(right.name)),
		default: 'getAll',
	};
}

const activeField: INodeProperties = {
	displayName: 'Active',
	name: 'active',
	type: 'boolean',
	default: true,
	description:
		'Whether time can be booked on it. Inactive records stay available for existing entries.',
};

const billableDefaultField: INodeProperties = {
	displayName: 'Billable by Default',
	name: 'billableDefault',
	type: 'boolean',
	default: true,
	description: 'Whether new time entries are billable by default',
};

const noteField: INodeProperties = {
	displayName: 'Note',
	name: 'note',
	type: 'string',
	typeOptions: { rows: 3 },
	default: '',
};

const numberField: INodeProperties = {
	displayName: 'Number',
	name: 'number',
	type: 'string',
	default: '',
};

const serviceAssignmentsField: INodeProperties = {
	displayName: 'Service IDs',
	name: 'serviceAssignments',
	type: 'string',
	default: '',
	placeholder: '12, 13',
	description:
		'Comma-separated IDs of the only services that can be booked on it. Empty means all services.',
};

/** Get Many with filters and sort for the resource. */
function listFields(resource: string, filters: INodeProperties[]): INodeProperties[] {
	return forOperations(
		resource,
		['getAll'],
		[
			...returnAllFields({}),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [activeFilter, ...filters, searchFilter],
			},
			sortField({}),
		],
	);
}

function updateFieldsField(options: INodeProperties[]): INodeProperties {
	return {
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		options: [...options].sort((left, right) => left.displayName.localeCompare(right.displayName)),
	};
}

function additionalFieldsField(options: INodeProperties[]): INodeProperties {
	return {
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		options,
	};
}

const nameField: INodeProperties = {
	displayName: 'Name',
	name: 'name',
	type: 'string',
	default: '',
};
const requiredName: INodeProperties = { ...nameField, required: true };

const completedFilter: INodeProperties = {
	displayName: 'Completed',
	name: 'completed',
	type: 'options',
	options: [
		{ name: 'Completed Only', value: 'true' },
		{ name: 'Open Only', value: 'false' },
	],
	default: 'false',
};

// ---------------------------------------------------------------- Customer

const customerFields: INodeProperties[] = [
	activeField,
	billableDefaultField,
	{ displayName: 'Color', name: 'color', type: 'options', options: CUSTOMER_COLORS, default: 5 },
	noteField,
	numberField,
	serviceAssignmentsField,
];

export const customerDescription: INodeProperties[] = [
	operationField('customer', 'customer'),
	...forOperations(
		'customer',
		['get', 'update', 'delete'],
		[customerField({ displayName: 'Customer', name: 'customerId', required: true, all: true })],
	),
	...forOperations(
		'customer',
		['create'],
		[requiredName, additionalFieldsField([...customerFields, additionalJsonField])],
	),
	...forOperations(
		'customer',
		['update'],
		[updateFieldsField([nameField, ...customerFields, additionalJsonField])],
	),
	...forOperations('customer', ['delete'], [deleteOptionsField({}, 'customer')]),
	...listFields('customer', []),
];

// ---------------------------------------------------------------- Project

const scheduleFields: INodeProperties[] = [
	{
		displayName: 'Automatic Completion',
		name: 'automaticCompletion',
		type: 'boolean',
		default: false,
		description: 'Whether it is completed automatically at the deadline',
	},
	{ displayName: 'Deadline', name: 'deadline', type: 'dateTime', default: '' },
	{
		displayName: 'Start Date',
		name: 'startDate',
		type: 'dateTime',
		default: '',
		description: 'Date from which time can be booked on it',
	},
];

const projectFields: INodeProperties[] = [
	activeField,
	billableDefaultField,
	...budgetFields,
	...scheduleFields,
	noteField,
	numberField,
	serviceAssignmentsField,
].sort((left, right) => left.displayName.localeCompare(right.displayName));

export const projectDescription: INodeProperties[] = [
	operationField('project', 'project', [
		{ name: 'Complete', value: 'complete', action: 'Complete a project' },
		{
			name: 'Reopen',
			value: 'reopen',
			action: 'Reopen a project',
			description: 'Reopen a completed project',
		},
	]),
	...forOperations(
		'project',
		['get', 'update', 'delete', 'complete', 'reopen'],
		[projectField({ displayName: 'Project', name: 'projectId', required: true, all: true })],
	),
	...forOperations(
		'project',
		['create'],
		[
			requiredName,
			customerField({ displayName: 'Customer', name: 'customersId', required: true }),
			additionalFieldsField([...projectFields, additionalJsonField]),
		],
	),
	...forOperations(
		'project',
		['update'],
		[
			updateFieldsField([
				customerField({ displayName: 'Customer', name: 'customersId' }),
				nameField,
				...projectFields,
				additionalJsonField,
			]),
		],
	),
	...forOperations('project', ['delete'], [deleteOptionsField({}, 'project')]),
	...listFields('project', [
		completedFilter,
		customerField({ displayName: 'Customer', name: 'customersId', all: true }),
	]),
];

// ---------------------------------------------------------------- Subproject

export const subprojectDescription: INodeProperties[] = [
	operationField('subproject', 'subproject', [
		{ name: 'Complete', value: 'complete', action: 'Complete a subproject' },
		{
			name: 'Reopen',
			value: 'reopen',
			action: 'Reopen a subproject',
			description: 'Reopen a completed subproject',
		},
	]),
	...forOperations(
		'subproject',
		['get', 'update', 'delete', 'complete', 'reopen'],
		[
			subprojectField({
				displayName: 'Subproject',
				name: 'subprojectId',
				required: true,
				all: true,
			}),
		],
	),
	...forOperations(
		'subproject',
		['create'],
		[
			projectField({ displayName: 'Project', name: 'projectsId', required: true }),
			requiredName,
			additionalFieldsField([...projectFields, additionalJsonField]),
		],
	),
	...forOperations(
		'subproject',
		['update'],
		[updateFieldsField([nameField, ...projectFields, additionalJsonField])],
	),
	...forOperations('subproject', ['delete'], [deleteOptionsField({}, 'subproject')]),
	...listFields('subproject', [
		completedFilter,
		projectField({ displayName: 'Project', name: 'projectsId', all: true }),
	]),
];

// ---------------------------------------------------------------- Service

const serviceFields: INodeProperties[] = [activeField, noteField, numberField];

export const serviceDescription: INodeProperties[] = [
	operationField('service', 'service'),
	...forOperations(
		'service',
		['get', 'update', 'delete'],
		[serviceField({ displayName: 'Service', name: 'serviceId', required: true, all: true })],
	),
	...forOperations(
		'service',
		['create'],
		[requiredName, additionalFieldsField([...serviceFields, additionalJsonField])],
	),
	...forOperations(
		'service',
		['update'],
		[updateFieldsField([nameField, ...serviceFields, additionalJsonField])],
	),
	...forOperations('service', ['delete'], [deleteOptionsField({}, 'service')]),
	...listFields('service', []),
];

// ---------------------------------------------------------------- Lump sum service

const priceField: INodeProperties = {
	displayName: 'Price',
	name: 'price',
	type: 'number',
	typeOptions: { minValue: 0, numberPrecision: 2 },
	default: 0,
	description: 'Price per unit',
};

const unitField: INodeProperties = {
	displayName: 'Unit',
	name: 'unit',
	type: 'string',
	default: '',
	placeholder: 'km',
};

export const lumpSumServiceDescription: INodeProperties[] = [
	operationField('lumpSumService', 'lump sum service'),
	...forOperations(
		'lumpSumService',
		['get', 'update', 'delete'],
		[
			lumpSumServiceField({
				displayName: 'Lump Sum Service',
				name: 'lumpSumServiceId',
				required: true,
				all: true,
			}),
		],
	),
	...forOperations(
		'lumpSumService',
		['create'],
		[
			requiredName,
			{ ...priceField, required: true },
			additionalFieldsField([...serviceFields, unitField, additionalJsonField]),
		],
	),
	...forOperations(
		'lumpSumService',
		['update'],
		[updateFieldsField([nameField, priceField, unitField, ...serviceFields, additionalJsonField])],
	),
	...forOperations('lumpSumService', ['delete'], [deleteOptionsField({}, 'lump sum service')]),
	...listFields('lumpSumService', []),
];
