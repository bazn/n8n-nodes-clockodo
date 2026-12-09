import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import {
	buildBody,
	clockodoApiRequest,
	clockodoApiRequestAllItems,
	getId,
	limitFor,
	splitBudget,
	toClockodoBody,
	unwrap,
} from '../GenericFunctions';

interface MasterDataSpec {
	/** List endpoint, e.g. `v4/projects`. */
	endpoint: string;
	/** Parameter holding the record of get, update and delete. */
	idParameter: string;
	label: string;
	/** Top-level parameters required on create, sent as they are (resource locators resolved). */
	required: string[];
	/** Whether the record has a budget and a "complete" endpoint (projects and subprojects). */
	project?: boolean;
}

const BODY_OPTIONS = {
	dateFields: ['startDate', 'deadline', 'exitDate'],
	idListFields: ['serviceAssignments', 'userIds'],
};

/** Collection to body, with the flat budget fields of projects turned into Clockodo's `budget` object. */
function collectionBody(
	this: IExecuteFunctions,
	collection: string,
	itemIndex: number,
	spec: MasterDataSpec,
): IDataObject {
	const fields = this.getNodeParameter(collection, itemIndex, {}) as IDataObject;
	if (!spec.project) return buildBody.call(this, fields, itemIndex, BODY_OPTIONS);
	const { rest, budget } = splitBudget(fields);
	const body = buildBody.call(this, rest, itemIndex, BODY_OPTIONS);
	return budget === undefined || 'budget' in body ? body : { ...body, budget };
}

/** Create, get, get many, update and delete of a v3/v4 master data resource (`{ data }` responses, paged lists). */
async function executeMasterData(
	this: IExecuteFunctions,
	spec: MasterDataSpec,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const recordPath = () =>
		`${spec.endpoint}/${getId.call(this, spec.idParameter, itemIndex, spec.label)}`;

	switch (operation) {
		case 'create': {
			const required = toClockodoBody(
				Object.fromEntries(
					spec.required.map((name) => [name, this.getNodeParameter(name, itemIndex)]),
				),
			);
			const body = {
				...required,
				...collectionBody.call(this, 'additionalFields', itemIndex, spec),
			};
			return unwrap(await clockodoApiRequest.call(this, 'POST', spec.endpoint, body));
		}

		case 'get':
			return unwrap(await clockodoApiRequest.call(this, 'GET', recordPath()));

		case 'getAll': {
			const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
			const sort = this.getNodeParameter('sort', itemIndex, '') as string;
			return clockodoApiRequestAllItems.call(
				this,
				spec.endpoint,
				'data',
				{ filter: toClockodoBody(filters), ...(sort ? { sort: [sort] } : {}) },
				limitFor.call(this, itemIndex),
			);
		}

		case 'update': {
			const updates = collectionBody.call(this, 'updateFields', itemIndex, spec);
			return unwrap(await clockodoApiRequest.call(this, 'PUT', recordPath(), updates));
		}

		case 'delete': {
			const id = getId.call(this, spec.idParameter, itemIndex, spec.label);
			const options = this.getNodeParameter('deleteOptions', itemIndex, {}) as IDataObject;
			const response = (await clockodoApiRequest.call(
				this,
				'DELETE',
				`${spec.endpoint}/${id}`,
				undefined,
				{
					dry_run: options.dryRun ? 'true' : undefined,
					force: options.force ? 'true' : undefined,
				},
			)) as IDataObject | undefined;
			return {
				success: true,
				...(response ?? {}),
				id,
				...(options.dryRun ? { dryRun: true } : {}),
			};
		}

		case 'complete':
		case 'reopen':
			if (spec.project) {
				return unwrap(
					await clockodoApiRequest.call(this, 'PUT', `${recordPath()}/complete`, {
						completed: operation === 'complete',
					}),
				);
			}
	}

	throw new NodeOperationError(this.getNode(), `Unsupported operation "${operation}"`, {
		itemIndex,
	});
}

const CUSTOMER: MasterDataSpec = {
	endpoint: 'v3/customers',
	idParameter: 'customerId',
	label: 'customer',
	required: ['name'],
};
const PROJECT: MasterDataSpec = {
	endpoint: 'v4/projects',
	idParameter: 'projectId',
	label: 'project',
	required: ['name', 'customersId'],
	project: true,
};
const SUBPROJECT: MasterDataSpec = {
	endpoint: 'v3/subprojects',
	idParameter: 'subprojectId',
	label: 'subproject',
	required: ['projectsId', 'name'],
	project: true,
};
const SERVICE: MasterDataSpec = {
	endpoint: 'v4/services',
	idParameter: 'serviceId',
	label: 'service',
	required: ['name'],
};
const LUMP_SUM_SERVICE: MasterDataSpec = {
	endpoint: 'v4/lumpSumServices',
	idParameter: 'lumpSumServiceId',
	label: 'lump sum service',
	required: ['name', 'price'],
};

export async function executeCustomer(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) {
	return executeMasterData.call(this, CUSTOMER, operation, itemIndex);
}

export async function executeProject(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) {
	return executeMasterData.call(this, PROJECT, operation, itemIndex);
}

export async function executeSubproject(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) {
	return executeMasterData.call(this, SUBPROJECT, operation, itemIndex);
}

export async function executeService(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) {
	return executeMasterData.call(this, SERVICE, operation, itemIndex);
}

export async function executeLumpSumService(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) {
	return executeMasterData.call(this, LUMP_SUM_SERVICE, operation, itemIndex);
}

export { executeMasterData, type MasterDataSpec };
