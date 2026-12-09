import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeParameterResourceLocator,
	IWebhookFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

export type ClockodoContext =
	| IExecuteFunctions
	| ILoadOptionsFunctions
	| IHookFunctions
	| IWebhookFunctions;

export const BASE_URL = 'https://my.clockodo.com/api';

/** Credential type names by the value of the node's "Authentication" parameter. */
export const CREDENTIAL_TYPES: Record<string, string> = {
	apiKey: 'clockodoApi',
	// a credential type name, not a secret
	// eslint-disable-next-line @n8n/community-nodes/no-hardcoded-secrets
	oAuth2: 'clockodoOAuth2Api',
};

/** Credential type chosen in the node's "Authentication" parameter (API key unless OAuth2 is selected). */
export function clockodoCredentialType(context: ClockodoContext): string {
	let authentication: unknown;
	try {
		authentication =
			'getInputData' in context
				? (context as IExecuteFunctions).getNodeParameter('authentication', 0, 'apiKey')
				: (context as ILoadOptionsFunctions | IWebhookFunctions).getNodeParameter(
						'authentication',
						'apiKey',
					);
	} catch {
		authentication = 'apiKey';
	}
	return authentication === 'oAuth2' ? CREDENTIAL_TYPES.oAuth2 : CREDENTIAL_TYPES.apiKey;
}

/** Clockodo answers 429 when one of its per-user limits (per minute, 15 minutes, hour, day) is reached. */
const RATE_LIMIT_STATUS = 429;
const MAX_RATE_LIMIT_RETRIES = 3;
const MAX_RATE_LIMIT_WAIT_MS = 60_000;

interface ErrorLike {
	httpCode?: string;
	response?: { status?: number; headers?: IDataObject; body?: unknown; data?: unknown };
	cause?: { response?: { status?: number; headers?: IDataObject; data?: unknown } };
}

export function statusOf(error: unknown): number | undefined {
	const candidate = error as ErrorLike;
	const status =
		candidate.httpCode ?? candidate.response?.status ?? candidate.cause?.response?.status;
	return status === undefined ? undefined : Number(status);
}

/** Wait time before retrying a rate-limited request, from the `Retry-After` header (seconds) or exponential. */
export function rateLimitWaitMs(error: unknown, attempt: number): number {
	const candidate = error as ErrorLike;
	const headers = candidate.response?.headers ?? candidate.cause?.response?.headers ?? {};
	const retryAfter = Number(headers['retry-after'] ?? headers['Retry-After']);
	const ms =
		Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 1000;
	return Math.min(ms, MAX_RATE_LIMIT_WAIT_MS);
}

function describeError(entry: unknown): string | undefined {
	if (typeof entry === 'string') return entry;
	if (!entry || typeof entry !== 'object') return undefined;
	const { message, path, error } = entry as { message?: unknown; path?: unknown; error?: unknown };
	if (message !== undefined) return path ? `${String(path)}: ${String(message)}` : String(message);
	if (error && typeof error === 'object') return describeError(error) ?? JSON.stringify(error);
	return JSON.stringify(entry);
}

/**
 * Builds a readable message from Clockodo's error bodies: `{ errors: [{ type, message, path }] }` (v3/v4),
 * `{ errors: [{ error: {…} }] }` (absences) or `{ error: { message } }` (v2).
 */
export function extractClockodoMessage(error: unknown): string | undefined {
	const candidate = error as ErrorLike;
	const body =
		candidate.response?.body ?? candidate.response?.data ?? candidate.cause?.response?.data;
	if (!body || typeof body !== 'object') return undefined;
	const {
		errors,
		error: single,
		message,
	} = body as { errors?: unknown; error?: unknown; message?: unknown };
	if (Array.isArray(errors) && errors.length) {
		const messages = errors.map(describeError).filter((text): text is string => Boolean(text));
		if (messages.length) return messages.join('; ');
	}
	if (single !== undefined) return describeError(single);
	return message === undefined ? undefined : String(message);
}

/**
 * Flattens query parameters the way Clockodo expects them: nested objects in brackets
 * (`filter[users_id]=5`) and arrays with empty brackets (`sort[]=name`). Empty values are dropped.
 */
export function flattenQuery(params: IDataObject, prefix = ''): Array<[string, string]> {
	const pairs: Array<[string, string]> = [];
	for (const [key, value] of Object.entries(params)) {
		const name = prefix ? `${prefix}[${key}]` : key;
		if (value === undefined || value === null || value === '') continue;
		if (Array.isArray(value)) {
			for (const element of value) {
				if (element === undefined || element === null || element === '') continue;
				pairs.push([`${name}[]`, String(element)]);
			}
		} else if (typeof value === 'object') {
			pairs.push(...flattenQuery(value as IDataObject, name));
		} else {
			pairs.push([name, String(value)]);
		}
	}
	return pairs;
}

export function buildUrl(endpoint: string, qs: IDataObject = {}): string {
	const base = /^https?:\/\//i.test(endpoint)
		? endpoint
		: `${BASE_URL}/${endpoint.replace(/^\/+/, '')}`;
	const query = new URLSearchParams(flattenQuery(qs)).toString();
	if (!query) return base;
	return `${base}${base.includes('?') ? '&' : '?'}${query}`;
}

/**
 * Request with the Clockodo credential. `endpoint` may be absolute or relative to
 * https://my.clockodo.com/api and includes the API version (e.g. `v2/entries`). Rate-limited
 * requests are retried.
 */
export async function clockodoApiRequest(
	this: ClockodoContext,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
	qs: IDataObject = {},
	extra: Partial<IHttpRequestOptions> = {},
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
	const options: IHttpRequestOptions = {
		method,
		url: buildUrl(endpoint, qs),
		json: true,
		// date-times are then returned as ISO 8601 UTC (e.g. 2026-10-27T08:00:00Z), as the request fields expect them
		headers: { Accept: 'application/json', 'X-ClockodoEnableIsoUtcDateTimes': '1' },
		...extra,
	};
	if (body !== undefined) {
		options.body = body;
	}

	const credentialType = clockodoCredentialType(this);
	for (let attempt = 0; ; attempt++) {
		try {
			return await this.helpers.httpRequestWithAuthentication.call(this, credentialType, options);
		} catch (error) {
			if (statusOf(error) === RATE_LIMIT_STATUS && attempt < MAX_RATE_LIMIT_RETRIES) {
				await sleep(rateLimitWaitMs(error, attempt));
				continue;
			}
			throw new NodeApiError(this.getNode(), error as JsonObject, {
				message: extractClockodoMessage(error),
			});
		}
	}
}

/** Largest page size per list endpoint, from the Clockodo API reference. */
export const MAX_PAGE_SIZE: Record<string, number> = {
	'v2/entries': 1000,
	'v3/users': 1000,
	'v3/teams': 1000,
};
const DEFAULT_MAX_PAGE_SIZE = 5000;

interface PagedResponse {
	paging?: { current_page?: number; count_pages?: number };
	[key: string]: unknown;
}

/**
 * Pages through a list endpoint (`page`/`items_per_page`, answers `{ paging, <key>: [...] }`).
 * Pass `limit` to stop after that many rows, or omit it to fetch every page.
 */
export async function clockodoApiRequestAllItems(
	this: ClockodoContext,
	endpoint: string,
	key: string,
	qs: IDataObject = {},
	limit?: number,
): Promise<IDataObject[]> {
	const maxPageSize = MAX_PAGE_SIZE[endpoint] ?? DEFAULT_MAX_PAGE_SIZE;
	const pageSize = limit ? Math.min(limit, maxPageSize) : maxPageSize;
	const results: IDataObject[] = [];
	for (let page = 1; ; page++) {
		const response = (await clockodoApiRequest.call(this, 'GET', endpoint, undefined, {
			...qs,
			page,
			items_per_page: pageSize,
		})) as PagedResponse;
		const rows = (response[key] as IDataObject[] | undefined) ?? [];
		results.push(...rows);
		const pageCount = response.paging?.count_pages ?? page;
		if (rows.length === 0 || page >= pageCount || (limit !== undefined && results.length >= limit))
			break;
	}
	return limit !== undefined ? results.slice(0, limit) : results;
}

/** `billableDefault` → `billable_default`, `customersId` → `customers_id`, `timeformat12h` → `timeformat_12h`. */
export function snakeCase(key: string): string {
	return key
		.replace(/([A-Z])/g, '_$1')
		.replace(/([a-z])(\d+)/g, '$1_$2')
		.replace(/^_/, '')
		.toLowerCase();
}

/** Reads a value that may be a plain string or a resource locator (e.g. inside a collection). */
export function resolveLocatorValue(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value === 'object' && 'value' in (value as IDataObject)) {
		const inner = (value as INodeParameterResourceLocator).value;
		return inner === undefined || inner === null || inner === '' ? undefined : String(inner);
	}
	return value === '' ? undefined : String(value);
}

/** Numeric id from a plain value or a resource locator, or undefined when empty. */
export function optionalId(value: unknown): number | undefined {
	const resolved = resolveLocatorValue(value);
	return resolved === undefined ? undefined : Number(resolved);
}

/** `2026-11-03T14:30:00+01:00` → `2026-11-03`. */
export function toClockodoDate(value: unknown): string | undefined {
	if (value === undefined || value === null || value === '') return undefined;
	return String(value).trim().slice(0, 10);
}

/** Offset of a time zone at the given instant, in milliseconds (wall clock minus UTC). */
function timeZoneOffsetMs(ms: number, timeZone: string): number {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23',
		})
			.formatToParts(new Date(ms))
			.map((part) => [part.type, part.value]),
	);
	const asUtc = Date.UTC(
		Number(parts.year),
		Number(parts.month) - 1,
		Number(parts.day),
		Number(parts.hour),
		Number(parts.minute),
		Number(parts.second),
	);
	return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * Clockodo expects date-times as ISO 8601 UTC without milliseconds (`2026-11-03T13:30:00Z`).
 * Values with an offset are converted directly; values without one are read as wall-clock time
 * in the given time zone (the workflow's time zone), a plain date as midnight of that day.
 */
export function toClockodoDateTime(value: unknown, timeZone: string): string | undefined {
	if (value === undefined || value === null || value === '') return undefined;
	const text = String(value).trim();
	let ms: number;
	if (/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
		ms = Date.parse(text.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
	} else {
		const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
		if (!match) return text;
		const [, year, month, day, hour = '0', minute = '0', second = '0'] = match;
		const guess = Date.UTC(
			Number(year),
			Number(month) - 1,
			Number(day),
			Number(hour),
			Number(minute),
			Number(second),
		);
		ms = guess - timeZoneOffsetMs(guess, timeZone);
		// a second pass corrects the result when the guess and the result lie on different sides of a DST change
		const corrected = guess - timeZoneOffsetMs(ms, timeZone);
		if (corrected !== ms) ms = corrected;
	}
	if (Number.isNaN(ms)) return text;
	return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Reads a resource locator or options parameter and returns its numeric Clockodo id. */
export function getId(
	this: IExecuteFunctions,
	parameterName: string,
	itemIndex: number,
	label = 'record',
): number {
	const value = String(
		this.getNodeParameter(parameterName, itemIndex, '', { extractValue: true }) ?? '',
	).trim();
	if (!/^\d+$/.test(value)) {
		throw new NodeOperationError(this.getNode(), `"${value}" is not a valid ${label} ID`, {
			itemIndex,
			description: 'Clockodo IDs are positive whole numbers',
		});
	}
	return Number(value);
}

export function parseIdList(value: unknown): number[] {
	const raw = Array.isArray(value)
		? value
		: typeof value === 'string' || typeof value === 'number'
			? String(value).split(',')
			: [];
	return raw
		.map((id) => String(id).trim())
		.filter((id) => /^\d+$/.test(id))
		.map(Number);
}

export function parseJsonParameter(
	this: IExecuteFunctions,
	value: unknown,
	parameterName: string,
	itemIndex: number,
): IDataObject {
	if (value === undefined || value === null || value === '') return {};
	if (typeof value === 'object' && !Array.isArray(value)) return value as IDataObject;
	try {
		const parsed = JSON.parse(String(value)) as unknown;
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
			return parsed as IDataObject;
	} catch {
		// handled below
	}
	throw new NodeOperationError(this.getNode(), `"${parameterName}" must be a JSON object`, {
		itemIndex,
	});
}

export interface BodyOptions {
	/** Parameter names sent as `YYYY-MM-DD`. */
	dateFields?: string[];
	/** Parameter names sent as ISO 8601 UTC date-times. */
	dateTimeFields?: string[];
	/** Parameter names that hold comma-separated or multi-select ids and are sent as arrays. */
	idListFields?: string[];
	timeZone?: string;
}

/**
 * Converts node parameters to a Clockodo body: keys become snake_case, empty strings are dropped,
 * resource locators are resolved, dates are formatted and raw JSON fields win.
 */
export function toClockodoBody(fields: IDataObject, options: BodyOptions = {}): IDataObject {
	const body: IDataObject = {};
	for (const [key, raw] of Object.entries(fields)) {
		if (key === 'additionalJson') continue;
		let value: unknown = raw;
		if (
			value &&
			typeof value === 'object' &&
			!Array.isArray(value) &&
			'value' in (value as IDataObject)
		) {
			value = resolveLocatorValue(value);
			if (value !== undefined && /^\d+$/.test(String(value))) value = Number(value);
		}
		if (value === undefined || value === null || value === '') continue;
		if (options.dateFields?.includes(key)) value = toClockodoDate(value);
		if (options.dateTimeFields?.includes(key))
			value = toClockodoDateTime(value, options.timeZone ?? 'UTC');
		if (options.idListFields?.includes(key)) value = parseIdList(value);
		body[snakeCase(key)] = value as IDataObject[keyof IDataObject];
	}
	return body;
}

/** Turns an "Additional Fields" / "Update Fields" collection into a request body; raw JSON fields win. */
export function buildBody(
	this: IExecuteFunctions,
	fields: IDataObject,
	itemIndex: number,
	options: BodyOptions = {},
): IDataObject {
	return {
		...toClockodoBody(fields, { timeZone: this.getTimezone(), ...options }),
		...parseJsonParameter.call(this, fields.additionalJson, 'Additional Fields (JSON)', itemIndex),
	};
}

/**
 * Budget object of projects and subprojects from the flat "Budget" fields. `none` removes the budget;
 * without a budget type the budget stays as it is.
 */
export function buildBudget(fields: IDataObject): IDataObject | null | undefined {
	const type = fields.budgetType as string | undefined;
	if (!type) return undefined;
	if (type === 'none') return null;
	return {
		monetary: type === 'money',
		hard: fields.budgetHard === true,
		amount: Number(fields.budgetAmount ?? 0),
	};
}

/** Removes the flat budget fields from a collection and returns them separately. */
export function splitBudget(fields: IDataObject): {
	rest: IDataObject;
	budget: IDataObject | null | undefined;
} {
	const { budgetType, budgetAmount, budgetHard, ...rest } = fields;
	return { rest, budget: buildBudget({ budgetType, budgetAmount, budgetHard }) };
}

/** Returns the id of the user the credential belongs to (`/v4/users/me`). */
export async function getCurrentUserId(this: ClockodoContext): Promise<number> {
	const me = (await clockodoApiRequest.call(this, 'GET', 'v4/users/me')) as {
		data: { id: number };
	};
	return me.data.id;
}

/** Returns the limit for Get Many operations, or undefined when all results are requested. */
export function limitFor(this: IExecuteFunctions, itemIndex: number): number | undefined {
	return this.getNodeParameter('returnAll', itemIndex)
		? undefined
		: (this.getNodeParameter('limit', itemIndex) as number);
}

/** Unwraps `{ data: … }` responses of the v3/v4 endpoints. */
export function unwrap(response: unknown, key = 'data'): IDataObject {
	if (response && typeof response === 'object' && key in (response as IDataObject)) {
		return (response as IDataObject)[key] as IDataObject;
	}
	return response as IDataObject;
}
