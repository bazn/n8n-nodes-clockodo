import type { INodePropertyOptions } from 'n8n-workflow';

/** Billability of time entries when they are created or clocked. */
export const BILLABLE_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Billable', value: 1 },
	{ name: 'Not Billable', value: 0 },
];

/** Billability on update; "billed" marks the entry as already invoiced. */
export const BILLABLE_UPDATE_OPTIONS: INodePropertyOptions[] = [
	...BILLABLE_OPTIONS,
	{ name: 'Billed', value: 2 },
];

/** Billability filter of `GET /v2/entries`; 12 matches entries that are billable or billed. */
export const BILLABLE_FILTER_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Billable (Not Yet Billed)', value: 1 },
	{ name: 'Billable or Billed', value: 12 },
	{ name: 'Billed', value: 2 },
	{ name: 'Not Billable', value: 0 },
];

/** Absence types from the Clockodo API reference (`AbsenceType`). */
export const ABSENCE_TYPES: INodePropertyOptions[] = [
	{ name: 'Holiday', value: 1, description: 'Regular holiday from the quota' },
	{ name: 'Home Office', value: 8, description: 'Planned hours get applied' },
	{ name: 'Maternity Protection', value: 7 },
	{ name: 'Military / Alternative Service', value: 14 },
	{ name: 'Quarantine', value: 13, description: 'Work not possible' },
	{ name: 'Reduction of Overtime', value: 3, description: 'Counted in hours, not days' },
	{ name: 'School / Further Education', value: 6 },
	{ name: 'Sick Day', value: 4 },
	{ name: 'Sick Day (Sickness Benefit)', value: 15 },
	{ name: 'Sick Day (Unpaid)', value: 11 },
	{ name: 'Sick Day of Child', value: 5 },
	{ name: 'Sick Day of Child (Unpaid)', value: 12 },
	{ name: 'Special Leave', value: 2 },
	{ name: 'Special Leave (Unpaid)', value: 10 },
	{ name: 'Work Out of Office', value: 9, description: 'Planned hours get applied' },
];

/** Absence statuses (`AbsenceStatus`). */
export const ABSENCE_STATUSES: INodePropertyOptions[] = [
	{ name: 'Approval Cancelled', value: 3 },
	{ name: 'Approved', value: 1 },
	{ name: 'Cancelled', value: 4, description: 'Request cancelled' },
	{ name: 'Declined', value: 2 },
	{ name: 'Requested', value: 0, description: 'Enquired, waiting for approval' },
];

/** Customer colors (`color` 1–9). */
export const CUSTOMER_COLORS: INodePropertyOptions[] = [
	{ name: 'Blood Orange', value: 1 },
	{ name: 'Blue Purple', value: 7 },
	{ name: 'Brand Blue', value: 6 },
	{ name: 'Caribbean', value: 4 },
	{ name: 'Chewing Gum', value: 9 },
	{ name: 'Light Green', value: 3 },
	{ name: 'Magenta', value: 8 },
	{ name: 'Sky', value: 5 },
	{ name: 'Sunflower', value: 2 },
];

export const BUDGET_TYPES: INodePropertyOptions[] = [
	{ name: 'Hours', value: 'hours', description: 'Budget in hours' },
	{ name: 'Money', value: 'money', description: 'Budget as an amount of money' },
	{ name: 'No Budget', value: 'none', description: 'Remove the budget' },
];

export const USER_ROLES: INodePropertyOptions[] = [
	{ name: 'Administrator', value: 'owner' },
	{ name: 'Worker', value: 'worker' },
];

export const USER_LANGUAGES: INodePropertyOptions[] = [
	{ name: 'English', value: 'en' },
	{ name: 'French', value: 'fr' },
	{ name: 'German', value: 'de' },
];

/** Detail level of user reports (`UserReportType`). */
export const USER_REPORT_TYPES: INodePropertyOptions[] = [
	{ name: 'Year', value: 0 },
	{ name: 'Year and Months', value: 1 },
	{ name: 'Year, Months and Weeks', value: 2 },
	{ name: 'Year, Months, Weeks and Days', value: 3 },
	{ name: 'Year, Months, Weeks and Days With Work Times', value: 4 },
];

export const SORT_OPTIONS: INodePropertyOptions[] = [
	{ name: 'ID Ascending', value: 'id' },
	{ name: 'ID Descending', value: '-id' },
	{ name: 'Name Ascending', value: 'name' },
	{ name: 'Name Descending', value: '-name' },
];

export interface WebhookEntity {
	/** Key of the entity in the webhook payload, e.g. `lump_sum_service`. */
	payloadKey: string;
	/** API path that returns the entity by id, if there is one. */
	endpoint?: string;
	/** Key of the entity in the GET response (`data` or `entry`). */
	responseKey?: string;
	label: string;
}

/** Entities that send webhook events, by the prefix of the event name. */
export const WEBHOOK_ENTITIES: Record<string, WebhookEntity> = {
	absence: {
		payloadKey: 'absence',
		endpoint: 'v4/absences',
		responseKey: 'data',
		label: 'Absence',
	},
	customer: {
		payloadKey: 'customer',
		endpoint: 'v3/customers',
		responseKey: 'data',
		label: 'Customer',
	},
	entry: { payloadKey: 'entry', endpoint: 'v2/entries', responseKey: 'entry', label: 'Time Entry' },
	holidays_carry: {
		payloadKey: 'holidays_carry',
		endpoint: 'v3/holidaysCarry',
		responseKey: 'data',
		label: 'Holidays Carryover',
	},
	holidays_quota: {
		payloadKey: 'holidays_quota',
		endpoint: 'v2/holidaysQuota',
		responseKey: 'data',
		label: 'Holidays Quota',
	},
	lump_sum_service: {
		payloadKey: 'lump_sum_service',
		endpoint: 'v4/lumpSumServices',
		responseKey: 'data',
		label: 'Lump Sum Service',
	},
	nonbusiness_group: {
		payloadKey: 'nonbusiness_group',
		endpoint: 'v2/nonbusinessGroups',
		responseKey: 'data',
		label: 'Nonbusiness Group',
	},
	overtime_carry: {
		payloadKey: 'overtime_carry',
		endpoint: 'v3/overtimeCarry',
		responseKey: 'data',
		label: 'Overtime Carryover',
	},
	project: {
		payloadKey: 'project',
		endpoint: 'v4/projects',
		responseKey: 'data',
		label: 'Project',
	},
	service: {
		payloadKey: 'service',
		endpoint: 'v4/services',
		responseKey: 'data',
		label: 'Service',
	},
	subproject: {
		payloadKey: 'subproject',
		endpoint: 'v3/subprojects',
		responseKey: 'data',
		label: 'Subproject',
	},
	team: { payloadKey: 'team', endpoint: 'v3/teams', responseKey: 'data', label: 'Team' },
	user: { payloadKey: 'user', endpoint: 'v3/users', responseKey: 'data', label: 'Co-Worker' },
	// there is no endpoint that returns a single change request by id
	work_time_change_request: {
		payloadKey: 'work_time_change_request',
		label: 'Work Time Change Request',
	},
};

/** Webhook events from the Clockodo API reference (`webhooks` section), as sent in `event_name`. */
export const WEBHOOK_EVENTS = [
	'absence.approved',
	'absence.created',
	'absence.deleted',
	'absence.updated',
	'customer.created',
	'customer.deleted',
	'customer.updated',
	'entry.created',
	'entry.deleted',
	'entry.started',
	'entry.stopped',
	'entry.updated',
	'holidays_carry.created',
	'holidays_carry.deleted',
	'holidays_carry.updated',
	'holidays_quota.created',
	'holidays_quota.deleted',
	'holidays_quota.updated',
	'lump_sum_service.created',
	'lump_sum_service.deleted',
	'lump_sum_service.updated',
	'nonbusiness_group.created',
	'nonbusiness_group.deleted',
	'nonbusiness_group.updated',
	'overtime_carry.created',
	'overtime_carry.deleted',
	'overtime_carry.updated',
	'project.budget_notification',
	'project.completed',
	'project.created',
	'project.deleted',
	'project.updated',
	'service.created',
	'service.deleted',
	'service.updated',
	'subproject.created',
	'subproject.deleted',
	'subproject.updated',
	'team.created',
	'team.deleted',
	'team.updated',
	'user.created',
	'user.deleted',
	'user.updated',
	'work_time_change_request.created',
	'work_time_change_request.deleted',
	'work_time_change_request.updated',
];

const ACTION_LABELS: Record<string, string> = {
	approved: 'Approved',
	budget_notification: 'Budget Threshold Reached',
	completed: 'Completed',
	created: 'Created',
	deleted: 'Deleted',
	started: 'Clock Started',
	stopped: 'Clock Stopped',
	updated: 'Updated',
};

/** `lump_sum_service.created` → `Lump Sum Service Created`. */
export function eventLabel(event: string): string {
	const [entity, action] = event.split('.');
	const entityLabel = WEBHOOK_ENTITIES[entity]?.label ?? entity;
	return `${entityLabel} ${ACTION_LABELS[action] ?? action}`;
}
