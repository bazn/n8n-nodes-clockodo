// Runs the compiled node with a stubbed n8n context and checks the requests it sends (no Clockodo account needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dist = path.join(__dirname, '..', '..', 'dist', 'nodes');
const { Clockodo } = require(path.join(dist, 'Clockodo', 'Clockodo.node.js'));
const { ClockodoTrigger } = require(path.join(dist, 'ClockodoTrigger', 'ClockodoTrigger.node.js'));

/** Reads a parameter like n8n does, including `extractValue` for resource locators. */
function parameterReader(parameters) {
	return (name, _itemIndex, fallback, options) => {
		const value = name.split('.').reduce((current, key) => (current == null ? undefined : current[key]), parameters);
		if (value === undefined) return fallback;
		if (options?.extractValue && value && typeof value === 'object' && 'value' in value) return value.value;
		return value;
	};
}

/** Executes the node once; `respond` answers each request. Returns the requests and the output. */
async function run(parameters, respond = () => ({})) {
	const requests = [];
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: parameterReader({ authentication: 'apiKey', ...parameters }),
		getNode: () => ({ name: 'Clockodo', type: 'clockodo', typeVersion: 1 }),
		getTimezone: () => 'Europe/Berlin',
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				const url = new URL(options.url);
				const request = {
					credentialType,
					method: options.method,
					path: url.pathname.replace('/api/', ''),
					query: [...url.searchParams.entries()],
					body: options.body,
				};
				requests.push(request);
				return respond(request);
			},
			returnJsonArray: (data) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (items, { itemData }) => items.map((item) => ({ ...item, pairedItem: itemData })),
		},
	};
	const [output] = await new Clockodo().execute.call(context);
	return { requests, output: output.map((item) => item.json) };
}

const rl = (value) => ({ __rl: true, mode: 'list', value: String(value) });

test('Time Entry → Create sends a time entry with UTC times', async () => {
	const { requests, output } = await run(
		{
			resource: 'entry',
			operation: 'create',
			entryType: 'time',
			customersId: rl(1),
			servicesId: rl(2),
			timeSince: '2026-11-03T08:00:00',
			timeUntil: '2026-11-03T12:30:00',
			billable: 1,
			additionalFields: { text: 'Workshop', projectsId: rl(3), usersId: rl('') },
		},
		() => ({ entry: { id: 99 } }),
	);
	assert.deepEqual(requests, [
		{
			credentialType: 'clockodoApi',
			method: 'POST',
			path: 'v2/entries',
			query: [],
			body: {
				customers_id: 1,
				billable: 1,
				time_since: '2026-11-03T07:00:00Z',
				time_until: '2026-11-03T11:30:00Z',
				services_id: 2,
				text: 'Workshop',
				projects_id: 3,
			},
		},
	]);
	assert.deepEqual(output, [{ id: 99 }]);
});

test('Time Entry → Get Many pages through the entries with filters', async () => {
	const { requests, output } = await run(
		{
			resource: 'entry',
			operation: 'getAll',
			timeSince: '2026-11-01T00:00:00',
			timeUntil: '2026-11-30T23:59:59',
			returnAll: true,
			filters: { usersId: rl(7), billable: 12 },
			options: {},
		},
		(request) => {
			const page = Number(new Map(request.query).get('page'));
			return { paging: { current_page: page, count_pages: 2 }, entries: [{ id: page }] };
		},
	);
	assert.equal(requests.length, 2);
	assert.deepEqual(requests[0].query, [
		['time_since', '2026-10-31T23:00:00Z'],
		['time_until', '2026-11-30T22:59:59Z'],
		['filter[users_id]', '7'],
		['filter[billable]', '12'],
		['page', '1'],
		['items_per_page', '1000'],
	]);
	assert.deepEqual(output, [{ id: 1 }, { id: 2 }]);
});

test('Clock → Stop without an entry ID stops the running entry', async () => {
	const { requests } = await run({ resource: 'clock', operation: 'stop', entryId: '', options: {} }, (request) =>
		request.method === 'GET' ? { running: { id: 55 } } : { stopped: { id: 55 } },
	);
	assert.deepEqual(
		requests.map((request) => `${request.method} ${request.path}`),
		['GET v2/clock', 'DELETE v2/clock/55'],
	);
});

test('Clock → Stop fails clearly when no clock is running', async () => {
	await assert.rejects(
		run({ resource: 'clock', operation: 'stop', entryId: '', options: {} }, () => ({ running: null })),
		/No clock is running/,
	);
});

test('Project → Create sends the budget object and dates', async () => {
	const { requests } = await run(
		{
			resource: 'project',
			operation: 'create',
			name: 'Relaunch',
			customersId: rl(4),
			additionalFields: { budgetType: 'money', budgetAmount: 12000, deadline: '2026-12-31T00:00:00.000+01:00' },
		},
		() => ({ data: { id: 8 } }),
	);
	assert.deepEqual(requests[0].body, {
		name: 'Relaunch',
		customers_id: 4,
		deadline: '2026-12-31',
		budget: { monetary: true, hard: false, amount: 12000 },
	});
});

test('Project → Complete and Customer → Get Many with filters and sort', async () => {
	const complete = await run({ resource: 'project', operation: 'complete', projectId: rl(8) }, () => ({ data: { id: 8 } }));
	assert.deepEqual(complete.requests[0], {
		credentialType: 'clockodoApi',
		method: 'PUT',
		path: 'v4/projects/8/complete',
		query: [],
		body: { completed: true },
	});

	const list = await run(
		{ resource: 'customer', operation: 'getAll', returnAll: false, limit: 10, filters: { active: 'true', fulltext: 'AG' }, sort: '-name' },
		() => ({ paging: { count_pages: 1 }, data: [{ id: 1 }] }),
	);
	assert.deepEqual(list.requests[0].query, [
		['filter[active]', 'true'],
		['filter[fulltext]', 'AG'],
		['sort[]', '-name'],
		['page', '1'],
		['items_per_page', '10'],
	]);
});

test('Absence → Get Many filters by year and slices to the limit', async () => {
	const { requests, output } = await run(
		{ resource: 'absence', operation: 'getAll', year: 2026, returnAll: false, limit: 1, filters: { type: [1, 4] } },
		() => ({ data: [{ id: 1 }, { id: 2 }] }),
	);
	assert.deepEqual(requests[0].query, [
		['filter[year][]', '2026'],
		['filter[type][]', '1'],
		['filter[type][]', '4'],
	]);
	assert.deepEqual(output, [{ id: 1 }]);
});

test('Co-Worker Report → Get uses the current co-worker when none is set', async () => {
	const { requests } = await run({ resource: 'userReport', operation: 'get', usersId: rl(''), year: 2026, type: 1 }, (request) =>
		request.path === 'v4/users/me' ? { data: { id: 3 } } : { userreport: { users_id: 3 } },
	);
	assert.deepEqual(
		requests.map((request) => `${request.path}?${new URLSearchParams(request.query)}`),
		['v4/users/me?', 'userreports/3?year=2026&type=1'],
	);
});

test('OAuth2 authentication uses the OAuth2 credential', async () => {
	const { requests } = await run({ authentication: 'oAuth2', resource: 'user', operation: 'getCurrent' }, () => ({
		data: { id: 1 },
	}));
	assert.equal(requests[0].credentialType, 'clockodoOAuth2Api');
});

/** Calls the trigger's webhook with a body and returns the result and the response status. */
async function receive(body, parameters = {}) {
	let status;
	const requests = [];
	const context = {
		getBodyData: () => body,
		getResponseObject: () => ({ status: (code) => ((status = code), { send: () => {} }) }),
		getNodeParameter: (name, fallback) => ({ events: ['entry.created'], token: 'secret-token', fetchRecord: true, authentication: 'apiKey', ...parameters })[name] ?? fallback,
		getNode: () => ({ name: 'Clockodo Trigger' }),
		helpers: {
			httpRequestWithAuthentication: async (_type, options) => {
				requests.push(options.url);
				return { entry: { id: 11, text: 'Meeting' } };
			},
			returnJsonArray: (data) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
		},
	};
	const result = await new ClockodoTrigger().webhook.call(context);
	return { result, status, requests };
}

test('trigger emits the event with the fetched record and hides the token', async () => {
	const { result, requests } = await receive({
		subscription_id: 1,
		event_name: 'entry.created',
		payload: { entry: { id: 11 } },
		token: 'secret-token',
	});
	assert.deepEqual(requests, ['https://my.clockodo.com/api/v2/entries/11']);
	const [json] = result.workflowData[0].map((item) => item.json);
	assert.equal(json.token, undefined);
	assert.deepEqual(json.record, { id: 11, text: 'Meeting' });
});

test('trigger rejects a wrong token, ignores other events and passes the validation secret', async () => {
	const wrong = await receive({ event_name: 'entry.created', payload: { entry: { id: 1 } }, token: 'nope' });
	assert.equal(wrong.status, 401);
	assert.equal(wrong.result.noWebhookResponse, true);

	const other = await receive({ event_name: 'absence.created', payload: { absence: { id: 1 } }, token: 'secret-token' });
	assert.equal(other.result.webhookResponse, 'Ignored');

	const validation = await receive({ secret: 'ABC-123' });
	assert.equal(validation.result.workflowData[0][0].json.secret, 'ABC-123');
});

test('trigger does not fetch deleted records', async () => {
	const { requests, result } = await receive(
		{ event_name: 'entry.deleted', payload: { entry: { id: 11 } }, token: 'secret-token' },
		{ events: ['*'] },
	);
	assert.deepEqual(requests, []);
	assert.equal(result.workflowData[0][0].json.event_name, 'entry.deleted');
});
