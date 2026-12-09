import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import {
	buildBody,
	clockodoApiRequest,
	clockodoApiRequestAllItems,
	getCurrentUserId,
	getId,
	limitFor,
	optionalId,
	toClockodoBody,
	toClockodoDate,
	unwrap,
} from '../GenericFunctions';
import { executeMasterData, type MasterDataSpec } from './masterData';

/** Uses the given co-worker, or the one the credential belongs to when none is set. */
async function userIdOrMe(this: IExecuteFunctions, value: unknown): Promise<number> {
	return optionalId(value) ?? getCurrentUserId.call(this);
}

/** The given year, or the current year for 0 or empty. */
export function yearOrCurrent(value: unknown, now = new Date()): number {
	const year = Number(value);
	return Number.isInteger(year) && year > 0 ? year : now.getFullYear();
}

// ---------------------------------------------------------------- Absence

const ABSENCE_DATE_FIELDS = ['dateSince', 'dateUntil'];

/** Filter of `GET /v4/absences`; multi-value filters are sent as arrays. */
export function absenceFilter(year: number, filters: IDataObject): IDataObject {
	const list = (value: unknown) => (Array.isArray(value) && value.length ? value : undefined);
	const usersId = optionalId(filters.usersId);
	const teamsId = optionalId(filters.teamsId);
	return {
		year: [year],
		users_id: usersId === undefined ? undefined : [usersId],
		teams_id: teamsId === undefined ? undefined : [teamsId],
		status: list(filters.status),
		type: list(filters.type),
		users_active: filters.usersActive === undefined ? undefined : String(filters.usersActive),
	};
}

export async function executeAbsence(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const absencePath = () => `v4/absences/${getId.call(this, 'absenceId', itemIndex, 'absence')}`;

	switch (operation) {
		case 'create': {
			const fields = buildBody.call(
				this,
				this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject,
				itemIndex,
				{
					dateFields: ABSENCE_DATE_FIELDS,
				},
			);
			return unwrap(
				await clockodoApiRequest.call(this, 'POST', 'v4/absences', {
					date_since: toClockodoDate(this.getNodeParameter('dateSince', itemIndex)),
					type: Number(this.getNodeParameter('type', itemIndex)),
					...fields,
				}),
			);
		}

		case 'get':
			return unwrap(await clockodoApiRequest.call(this, 'GET', absencePath()));

		case 'getAll': {
			const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
			const year = yearOrCurrent(this.getNodeParameter('year', itemIndex, 0));
			// absences are not paged
			const response = (await clockodoApiRequest.call(this, 'GET', 'v4/absences', undefined, {
				filter: absenceFilter(year, filters),
			})) as { data?: IDataObject[] };
			const rows = response.data ?? [];
			const limit = limitFor.call(this, itemIndex);
			return limit === undefined ? rows : rows.slice(0, limit);
		}

		case 'update': {
			const updates = buildBody.call(
				this,
				this.getNodeParameter('updateFields', itemIndex, {}) as IDataObject,
				itemIndex,
				{
					dateFields: ABSENCE_DATE_FIELDS,
				},
			);
			return unwrap(await clockodoApiRequest.call(this, 'PUT', absencePath(), updates));
		}

		case 'delete': {
			const id = getId.call(this, 'absenceId', itemIndex, 'absence');
			await clockodoApiRequest.call(this, 'DELETE', `v4/absences/${id}`);
			return { success: true, id };
		}
	}

	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}

// ---------------------------------------------------------------- Team

const TEAM: MasterDataSpec = {
	endpoint: 'v3/teams',
	idParameter: 'teamId',
	label: 'team',
	required: ['name'],
};

export async function executeTeam(this: IExecuteFunctions, operation: string, itemIndex: number) {
	return executeMasterData.call(this, TEAM, operation, itemIndex);
}

// ---------------------------------------------------------------- Co-worker (user)

const USER: MasterDataSpec = {
	endpoint: 'v3/users',
	idParameter: 'userId',
	label: 'co-worker',
	required: ['name', 'email', 'role'],
};

export async function executeUser(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getCurrent')
		return unwrap(await clockodoApiRequest.call(this, 'GET', 'v4/users/me'));
	return executeMasterData.call(this, USER, operation, itemIndex);
}

// ---------------------------------------------------------------- Work time

export async function executeWorkTime(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getAll') {
		return clockodoApiRequestAllItems.call(this, 'v2/workTimes', 'work_time_days', {
			users_id: await userIdOrMe.call(this, this.getNodeParameter('usersId', itemIndex, '')),
			date_since: toClockodoDate(this.getNodeParameter('dateSince', itemIndex)),
			date_until: toClockodoDate(this.getNodeParameter('dateUntil', itemIndex)),
		});
	}
	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}

// ---------------------------------------------------------------- User report

export async function executeUserReport(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const qs = toClockodoBody({
		year: yearOrCurrent(this.getNodeParameter('year', itemIndex, 0)),
		type: this.getNodeParameter('type', itemIndex, 0) as number,
	});
	switch (operation) {
		case 'get': {
			const usersId = await userIdOrMe.call(this, this.getNodeParameter('usersId', itemIndex, ''));
			return unwrap(
				await clockodoApiRequest.call(this, 'GET', `userreports/${usersId}`, undefined, qs),
				'userreport',
			);
		}
		case 'getAll': {
			const response = (await clockodoApiRequest.call(
				this,
				'GET',
				'userreports',
				undefined,
				qs,
			)) as IDataObject;
			return (response.userreports as IDataObject[] | undefined) ?? [];
		}
	}
	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}
