import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import {
	buildBody,
	clockodoApiRequest,
	clockodoApiRequestAllItems,
	getId,
	limitFor,
	optionalId,
	toClockodoBody,
	toClockodoDateTime,
	unwrap,
} from '../GenericFunctions';

const ENTRY_DATE_TIME_FIELDS = ['timeSince', 'timeUntil'];

// ---------------------------------------------------------------- Clock

/** Id of the given entry, or of the entry that is running now for the co-worker. */
async function runningEntryId(
	this: IExecuteFunctions,
	itemIndex: number,
	usersId?: number,
): Promise<number> {
	const given = String(this.getNodeParameter('entryId', itemIndex, '') ?? '').trim();
	if (given) {
		if (!/^\d+$/.test(given)) {
			throw new NodeOperationError(this.getNode(), `"${given}" is not a valid entry ID`, {
				itemIndex,
			});
		}
		return Number(given);
	}
	const clock = (await clockodoApiRequest.call(this, 'GET', 'v2/clock', undefined, {
		users_id: usersId,
	})) as IDataObject;
	const running = clock.running as IDataObject | null;
	if (!running) {
		throw new NodeOperationError(this.getNode(), 'No clock is running', {
			itemIndex,
			description: 'Start the clock first, or enter the ID of the running entry',
		});
	}
	return running.id as number;
}

export async function executeClock(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
	const usersId = optionalId(options.usersId);

	switch (operation) {
		case 'getRunning':
			return (await clockodoApiRequest.call(this, 'GET', 'v2/clock', undefined, {
				users_id: usersId,
			})) as IDataObject;

		case 'start': {
			const fields = buildBody.call(
				this,
				this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject,
				itemIndex,
				{
					dateTimeFields: ['timeSince'],
				},
			);
			return (await clockodoApiRequest.call(this, 'POST', 'v2/clock', {
				customers_id: getId.call(this, 'customersId', itemIndex, 'customer'),
				services_id: getId.call(this, 'servicesId', itemIndex, 'service'),
				...fields,
			})) as IDataObject;
		}

		case 'stop': {
			const id = await runningEntryId.call(this, itemIndex, usersId);
			return (await clockodoApiRequest.call(this, 'DELETE', `v2/clock/${id}`, undefined, {
				users_id: usersId,
				time_until: toClockodoDateTime(options.timeUntil, this.getTimezone()),
			})) as IDataObject;
		}

		case 'changeStart': {
			const id = await runningEntryId.call(this, itemIndex, usersId);
			return (await clockodoApiRequest.call(this, 'PUT', `v2/clock/${id}`, {
				time_since: toClockodoDateTime(
					this.getNodeParameter('timeSince', itemIndex),
					this.getTimezone(),
				),
			})) as IDataObject;
		}
	}

	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}

// ---------------------------------------------------------------- Time entry

/** Required fields of a new entry, by entry type (time, lump sum value or lump sum service). */
export function entryTypeFields(
	entryType: string,
	values: IDataObject,
	timeZone: string,
): IDataObject {
	const timeSince = toClockodoDateTime(values.timeSince, timeZone);
	if (entryType === 'lumpsumService') {
		return {
			time_since: timeSince,
			lumpsum_services_id: optionalId(values.lumpsumServicesId),
			lumpsum_services_amount: Number(values.lumpsumServicesAmount),
		};
	}
	if (entryType === 'lumpsumValue') {
		return {
			time_since: timeSince,
			services_id: optionalId(values.servicesId),
			lumpsum: Number(values.lumpsum),
		};
	}
	return {
		time_since: timeSince,
		time_until: toClockodoDateTime(values.timeUntil, timeZone),
		services_id: optionalId(values.servicesId),
	};
}

export async function executeEntry(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const entryPath = () => `v2/entries/${getId.call(this, 'entryId', itemIndex, 'entry')}`;

	switch (operation) {
		case 'create': {
			const entryType = this.getNodeParameter('entryType', itemIndex, 'time') as string;
			const get = (name: string) =>
				this.getNodeParameter(name, itemIndex, '', { extractValue: true });
			const required =
				entryType === 'lumpsumService'
					? {
							timeSince: get('timeSince'),
							lumpsumServicesId: get('lumpsumServicesId'),
							lumpsumServicesAmount: get('lumpsumServicesAmount'),
						}
					: entryType === 'lumpsumValue'
						? {
								timeSince: get('timeSince'),
								servicesId: get('servicesId'),
								lumpsum: get('lumpsum'),
							}
						: {
								timeSince: get('timeSince'),
								timeUntil: get('timeUntil'),
								servicesId: get('servicesId'),
							};
			const fields = buildBody.call(
				this,
				this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject,
				itemIndex,
			);
			const response = (await clockodoApiRequest.call(this, 'POST', 'v2/entries', {
				customers_id: getId.call(this, 'customersId', itemIndex, 'customer'),
				billable: Number(this.getNodeParameter('billable', itemIndex, 1)),
				...entryTypeFields(entryType, required, this.getTimezone()),
				...fields,
			})) as IDataObject;
			return unwrap(response, 'entry');
		}

		case 'get':
			return unwrap(await clockodoApiRequest.call(this, 'GET', entryPath()), 'entry');

		case 'getAll': {
			const timeZone = this.getTimezone();
			const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
			const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
			return clockodoApiRequestAllItems.call(
				this,
				'v2/entries',
				'entries',
				{
					time_since: toClockodoDateTime(this.getNodeParameter('timeSince', itemIndex), timeZone),
					time_until: toClockodoDateTime(this.getNodeParameter('timeUntil', itemIndex), timeZone),
					enhanced_list: options.enhancedList ? 'true' : undefined,
					filter: toClockodoBody(filters),
				},
				limitFor.call(this, itemIndex),
			);
		}

		case 'update': {
			const updates = buildBody.call(
				this,
				this.getNodeParameter('updateFields', itemIndex, {}) as IDataObject,
				itemIndex,
				{
					dateTimeFields: ENTRY_DATE_TIME_FIELDS,
				},
			);
			return unwrap(await clockodoApiRequest.call(this, 'PUT', entryPath(), updates), 'entry');
		}

		case 'delete': {
			const id = getId.call(this, 'entryId', itemIndex, 'entry');
			await clockodoApiRequest.call(this, 'DELETE', `v2/entries/${id}`);
			return { success: true, id };
		}
	}

	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}
