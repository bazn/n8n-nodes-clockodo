import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';

import {
	clockodoApiRequest,
	clockodoApiRequestAllItems,
	resolveLocatorValue,
} from './GenericFunctions';

const LIST_PAGE_SIZE = 50;

interface ListSearchSpec {
	endpoint: string;
	name: (row: IDataObject) => string;
	/** Additional filters, e.g. the projects of the selected customer. */
	filter?: IDataObject;
	/** Only active records (Clockodo keeps inactive records for old entries). */
	activeOnly?: boolean;
}

/** Searchable list for resource locators, filtered with Clockodo's `filter[fulltext]`. */
async function listSearchRows(
	this: ILoadOptionsFunctions,
	spec: ListSearchSpec,
	search?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = paginationToken ? Number(paginationToken) : 1;
	const response = (await clockodoApiRequest.call(this, 'GET', spec.endpoint, undefined, {
		page,
		items_per_page: LIST_PAGE_SIZE,
		sort: ['name'],
		filter: {
			...(spec.activeOnly !== false ? { active: true } : {}),
			...spec.filter,
			...(search ? { fulltext: search } : {}),
		},
	})) as { data?: IDataObject[]; paging?: { count_pages?: number } };
	const rows = response.data ?? [];
	return {
		results: rows.map((row) => ({ name: spec.name(row), value: String(row.id) })),
		paginationToken: page < (response.paging?.count_pages ?? page) ? String(page + 1) : undefined,
	};
}

const withNumber = (row: IDataObject) =>
	[row.number, row.name].filter(Boolean).join(' · ') || String(row.id);

/** Reads another parameter of the node (top level or inside the current collection) without failing. */
function currentId(this: ILoadOptionsFunctions, ...names: string[]): string | undefined {
	for (const name of names) {
		for (const path of [
			name,
			`additionalFields.${name}`,
			`updateFields.${name}`,
			`filters.${name}`,
		]) {
			try {
				const value = resolveLocatorValue(this.getCurrentNodeParameter(path));
				if (value && /^\d+$/.test(value)) return value;
			} catch {
				// parameter not present for this operation
			}
		}
	}
	return undefined;
}

const userName = (row: IDataObject) =>
	[row.name, row.email ? `(${String(row.email)})` : ''].filter(Boolean).join(' ') || String(row.id);

const lumpSumServiceName = (row: IDataObject) =>
	`${withNumber(row)} (${String(row.price)}${row.unit ? ` / ${String(row.unit)}` : ''})`;

type ListSearchMethod = (
	this: ILoadOptionsFunctions,
	search?: string,
	paginationToken?: string,
) => Promise<INodeListSearchResult>;

/** List of records to choose from; `all` also lists inactive (and completed) records, e.g. to read or update them. */
function search(spec: (context: ILoadOptionsFunctions) => ListSearchSpec): ListSearchMethod {
	return async function (this: ILoadOptionsFunctions, text?: string, paginationToken?: string) {
		return listSearchRows.call(this, spec(this), text, paginationToken);
	};
}

export const listSearch: Record<string, ListSearchMethod> = {
	// records that new time entries can be booked on: active, projects not completed
	searchCustomers: search(() => ({ endpoint: 'v3/customers', name: withNumber })),
	searchProjects: search((context) => {
		const customerId = currentId.call(context, 'customersId');
		return {
			endpoint: 'v4/projects',
			name: withNumber,
			filter: { completed: false, ...(customerId ? { customers_id: Number(customerId) } : {}) },
		};
	}),
	searchSubprojects: search((context) => {
		const projectId = currentId.call(context, 'projectsId');
		return {
			endpoint: 'v3/subprojects',
			name: withNumber,
			filter: { completed: false, ...(projectId ? { projects_id: Number(projectId) } : {}) },
		};
	}),
	searchServices: search(() => ({ endpoint: 'v4/services', name: withNumber })),
	searchLumpSumServices: search(() => ({
		endpoint: 'v4/lumpSumServices',
		name: lumpSumServiceName,
	})),
	searchUsers: search(() => ({ endpoint: 'v3/users', name: userName })),
	searchTeams: search(() => ({
		endpoint: 'v3/teams',
		name: (row) => String(row.name ?? row.id),
		activeOnly: false,
	})),

	// every record, for get, update, delete and filters
	searchCustomersAll: search(() => ({
		endpoint: 'v3/customers',
		name: withNumber,
		activeOnly: false,
	})),
	searchProjectsAll: search(() => ({
		endpoint: 'v4/projects',
		name: withNumber,
		activeOnly: false,
	})),
	searchSubprojectsAll: search(() => ({
		endpoint: 'v3/subprojects',
		name: withNumber,
		activeOnly: false,
	})),
	searchServicesAll: search(() => ({
		endpoint: 'v4/services',
		name: withNumber,
		activeOnly: false,
	})),
	searchLumpSumServicesAll: search(() => ({
		endpoint: 'v4/lumpSumServices',
		name: lumpSumServiceName,
		activeOnly: false,
	})),
	searchUsersAll: search(() => ({ endpoint: 'v3/users', name: userName, activeOnly: false })),
};

export const loadOptions = {
	async getUsers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const rows = await clockodoApiRequestAllItems.call(this, 'v3/users', 'data', {
			filter: { active: true },
		});
		return rows
			.map((row) => ({ name: userName(row), value: row.id as number }))
			.sort((left, right) => left.name.localeCompare(right.name));
	},
	async getTeams(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const rows = await clockodoApiRequestAllItems.call(this, 'v3/teams', 'data');
		return rows
			.map((row) => ({ name: String(row.name ?? row.id), value: row.id as number }))
			.sort((left, right) => left.name.localeCompare(right.name));
	},
};
