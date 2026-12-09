import type { INodeProperties } from 'n8n-workflow';

import {
	ABSENCE_STATUSES,
	ABSENCE_TYPES,
	USER_LANGUAGES,
	USER_REPORT_TYPES,
	USER_ROLES,
} from '../constants';
import {
	activeFilter,
	additionalJsonField,
	deleteOptionsField,
	forOperations,
	ownerUserField,
	returnAllFields,
	searchFilter,
	teamField,
	userField,
} from './shared';

const byName = (left: INodeProperties, right: INodeProperties) =>
	left.displayName.localeCompare(right.displayName);

const yearField = (displayOptions?: INodeProperties['displayOptions']): INodeProperties => ({
	displayName: 'Year',
	name: 'year',
	type: 'number',
	typeOptions: { minValue: 0 },
	default: 0,
	description: '0 means the current year',
	displayOptions,
});

// ---------------------------------------------------------------- Absence

const absenceFields: INodeProperties[] = [
	{
		displayName: 'Half Day',
		name: 'halfDay',
		type: 'boolean',
		default: false,
		description: 'Whether the absence covers only half a day (start and end on the same day)',
	},
	{
		displayName: 'Hours',
		name: 'countHours',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 2 },
		default: 0,
		description: 'Hours of a reduction of overtime',
	},
	{ displayName: 'Note', name: 'note', type: 'string', typeOptions: { rows: 2 }, default: '' },
	{
		displayName: 'Public Note',
		name: 'publicNote',
		type: 'string',
		typeOptions: { rows: 2 },
		default: '',
		description: 'Note that every co-worker who sees the absence can read',
	},
	{
		displayName: 'Sick Note',
		name: 'sickNote',
		type: 'boolean',
		default: false,
		description: 'Whether a sick note was handed in (sick days only)',
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		options: ABSENCE_STATUSES,
		default: 1,
		description: 'Approving or declining needs the right to manage absences',
	},
	{
		displayName: 'Until',
		name: 'dateUntil',
		type: 'dateTime',
		default: '',
		description:
			'Last day of the absence; empty means a single day. Must be in the same year as the start.',
	},
];

export const absenceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['absence'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create an absence' },
			{ name: 'Delete', value: 'delete', action: 'Delete an absence' },
			{ name: 'Get', value: 'get', action: 'Get an absence' },
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many absences',
				description: 'List the absences of a year',
			},
			{ name: 'Update', value: 'update', action: 'Update an absence' },
		],
		default: 'getAll',
	},
	...forOperations(
		'absence',
		['get', 'update', 'delete'],
		[{ displayName: 'Absence ID', name: 'absenceId', type: 'string', required: true, default: '' }],
	),
	...forOperations(
		'absence',
		['create'],
		[
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				options: ABSENCE_TYPES,
				default: 1,
				required: true,
			},
			{
				displayName: 'From',
				name: 'dateSince',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'First day of the absence',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [ownerUserField(), ...absenceFields, additionalJsonField].sort(byName),
			},
		],
	),
	...forOperations(
		'absence',
		['update'],
		[
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: (
					[
						{ displayName: 'From', name: 'dateSince', type: 'dateTime', default: '' },
						{
							displayName: 'Type',
							name: 'type',
							type: 'options',
							options: ABSENCE_TYPES,
							default: 1,
						},
						...absenceFields,
						additionalJsonField,
					] as INodeProperties[]
				).sort(byName),
			},
		],
	),
	...forOperations(
		'absence',
		['getAll'],
		[
			yearField(),
			...returnAllFields({}),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [
					{
						displayName: 'Active Co-Workers Only',
						name: 'usersActive',
						type: 'boolean',
						default: true,
					},
					userField({ displayName: 'Co-Worker', name: 'usersId', all: true }),
					{
						displayName: 'Status',
						name: 'status',
						type: 'multiOptions',
						options: ABSENCE_STATUSES,
						default: [],
					},
					teamField({ displayName: 'Team', name: 'teamsId' }),
					{
						displayName: 'Type',
						name: 'type',
						type: 'multiOptions',
						options: ABSENCE_TYPES,
						default: [],
					},
				],
			},
		],
	),
];

// ---------------------------------------------------------------- Team

const teamFields: INodeProperties[] = [
	userField({ displayName: 'Leader', name: 'leader', all: true }),
	{
		displayName: 'Member IDs',
		name: 'userIds',
		type: 'string',
		default: '',
		placeholder: '12, 13',
		description:
			'Comma-separated IDs of the co-workers in the team. On update, replaces the members.',
	},
];

export const teamDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['team'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a team' },
			{ name: 'Delete', value: 'delete', action: 'Delete a team' },
			{ name: 'Get', value: 'get', action: 'Get a team' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many teams' },
			{ name: 'Update', value: 'update', action: 'Update a team' },
		],
		default: 'getAll',
	},
	...forOperations(
		'team',
		['get', 'update', 'delete'],
		[teamField({ displayName: 'Team', name: 'teamId', required: true })],
	),
	...forOperations(
		'team',
		['create'],
		[
			{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: teamFields,
			},
		],
	),
	...forOperations(
		'team',
		['update'],
		[
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [
					...teamFields,
					{ displayName: 'Name', name: 'name', type: 'string', default: '' },
				],
			},
		],
	),
	...forOperations(
		'team',
		['getAll'],
		[
			...returnAllFields({}),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [searchFilter],
			},
		],
	),
];

// ---------------------------------------------------------------- Co-worker (user)

const userFields: INodeProperties[] = [
	{ displayName: 'Active', name: 'active', type: 'boolean', default: true },
	userField({
		displayName: 'Boss',
		name: 'boss',
		all: true,
		description: 'Team leader of the co-worker',
	}),
	{
		displayName: 'Exit Date',
		name: 'exitDate',
		type: 'dateTime',
		default: '',
		description: 'The co-worker is archived on this date',
	},
	{
		displayName: 'Language',
		name: 'language',
		type: 'options',
		options: USER_LANGUAGES,
		default: 'de',
	},
	{ displayName: 'Personnel Number', name: 'number', type: 'string', default: '' },
	{
		displayName: 'Send Welcome Email',
		name: 'mailToUser',
		type: 'boolean',
		default: false,
		description: 'Whether Clockodo emails the co-worker their access',
	},
	{ displayName: 'Start Date', name: 'startDate', type: 'dateTime', default: '' },
	teamField({ displayName: 'Team', name: 'teamsId' }),
	{
		displayName: 'Time Zone',
		name: 'timezone',
		type: 'string',
		default: '',
		placeholder: 'Europe/Berlin',
	},
	{ displayName: 'Week Starts on Monday', name: 'weekstartMonday', type: 'boolean', default: true },
];

export const userDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['user'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a coworker' },
			{ name: 'Delete', value: 'delete', action: 'Delete a coworker' },
			{ name: 'Get', value: 'get', action: 'Get a coworker' },
			{
				name: 'Get Current',
				value: 'getCurrent',
				action: 'Get the current coworker',
				description: 'Get the co-worker the credential belongs to',
			},
			{ name: 'Get Many', value: 'getAll', action: 'Get many coworkers' },
			{ name: 'Update', value: 'update', action: 'Update a coworker' },
		],
		default: 'getCurrent',
	},
	...forOperations(
		'user',
		['get', 'update', 'delete'],
		[userField({ displayName: 'Co-Worker', name: 'userId', required: true, all: true })],
	),
	...forOperations(
		'user',
		['create'],
		[
			{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'name@email.com',
				required: true,
				default: '',
			},
			{
				displayName: 'Role',
				name: 'role',
				type: 'options',
				options: USER_ROLES,
				default: 'worker',
				required: true,
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [...userFields, additionalJsonField].sort(byName),
			},
		],
	),
	...forOperations(
		'user',
		['update'],
		[
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: (
					[
						...userFields.filter((field) => field.name !== 'mailToUser'),
						{
							displayName: 'Email',
							name: 'email',
							type: 'string',
							placeholder: 'name@email.com',
							default: '',
						},
						{ displayName: 'Name', name: 'name', type: 'string', default: '' },
						{
							displayName: 'Role',
							name: 'role',
							type: 'options',
							options: USER_ROLES,
							default: 'worker',
						},
						additionalJsonField,
					] as INodeProperties[]
				).sort(byName),
			},
		],
	),
	...forOperations('user', ['delete'], [deleteOptionsField({}, 'co-worker')]),
	...forOperations(
		'user',
		['getAll'],
		[
			...returnAllFields({}),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [activeFilter, searchFilter, teamField({ displayName: 'Team', name: 'teamsId' })],
			},
		],
	),
];

// ---------------------------------------------------------------- Work time

export const workTimeDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['workTime'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get work times',
				description: 'Get the work time intervals of a co-worker per day',
			},
		],
		default: 'getAll',
	},
	...forOperations(
		'workTime',
		['getAll'],
		[
			ownerUserField(),
			{
				displayName: 'From',
				name: 'dateSince',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'First day',
			},
			{
				displayName: 'To',
				name: 'dateUntil',
				type: 'dateTime',
				required: true,
				default: '',
				description: 'Last day',
			},
		],
	),
];

// ---------------------------------------------------------------- User report

export const userReportDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['userReport'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get the report of a coworker',
				description: 'Target and actual hours, overtime and holidays of a co-worker',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get the reports of all coworkers',
				description: 'Reports of every co-worker the credential may see',
			},
		],
		default: 'get',
	},
	...forOperations('userReport', ['get'], [ownerUserField()]),
	...forOperations(
		'userReport',
		['get', 'getAll'],
		[
			yearField(),
			{
				displayName: 'Detail',
				name: 'type',
				type: 'options',
				options: USER_REPORT_TYPES,
				default: 0,
				description: 'How detailed the report is',
			},
		],
	),
];
