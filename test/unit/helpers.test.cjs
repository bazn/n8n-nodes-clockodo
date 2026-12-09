// Unit tests for pure helpers. Run with `npm test` (builds first, then uses node:test against dist/).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dist = path.join(__dirname, '..', '..', 'dist', 'nodes');
const g = require(path.join(dist, 'Clockodo', 'GenericFunctions.js'));
const { entryTypeFields } = require(path.join(dist, 'Clockodo', 'actions', 'time.js'));
const { absenceFilter, yearOrCurrent } = require(path.join(dist, 'Clockodo', 'actions', 'staff.js'));
const { eventLabel, WEBHOOK_EVENTS, WEBHOOK_ENTITIES } = require(path.join(dist, 'Clockodo', 'constants.js'));
const trigger = require(path.join(dist, 'ClockodoTrigger', 'ClockodoTrigger.node.js'));
const { Clockodo } = require(path.join(dist, 'Clockodo', 'Clockodo.node.js'));

test('snakeCase converts parameter names to Clockodo attribute names', () => {
	assert.equal(g.snakeCase('customersId'), 'customers_id');
	assert.equal(g.snakeCase('billableDefault'), 'billable_default');
	assert.equal(g.snakeCase('lumpsumServicesAmount'), 'lumpsum_services_amount');
	assert.equal(g.snakeCase('timeformat12h'), 'timeformat_12h');
	assert.equal(g.snakeCase('note'), 'note');
});

test('flattenQuery builds bracket notation and drops empty values', () => {
	assert.deepEqual(
		g.flattenQuery({
			time_since: '2026-10-01T00:00:00Z',
			filter: { users_id: 5, text: '', billable: 0, year: [2026], customers_id: undefined },
			sort: ['-name'],
			page: 2,
		}),
		[
			['time_since', '2026-10-01T00:00:00Z'],
			['filter[users_id]', '5'],
			['filter[billable]', '0'],
			['filter[year][]', '2026'],
			['sort[]', '-name'],
			['page', '2'],
		],
	);
	assert.equal(
		g.buildUrl('v4/projects', { filter: { active: 'true' } }),
		'https://my.clockodo.com/api/v4/projects?filter%5Bactive%5D=true',
	);
	assert.equal(g.buildUrl('/v2/clock'), 'https://my.clockodo.com/api/v2/clock');
});

test('toClockodoDateTime converts to ISO UTC and reads wall-clock values in the workflow time zone', () => {
	assert.equal(g.toClockodoDateTime('2026-11-03T14:30:00.000+01:00', 'Europe/Berlin'), '2026-11-03T13:30:00Z');
	assert.equal(g.toClockodoDateTime('2026-11-03T13:30:00Z', 'Europe/Berlin'), '2026-11-03T13:30:00Z');
	assert.equal(g.toClockodoDateTime('2026-11-03T14:30:00', 'Europe/Berlin'), '2026-11-03T13:30:00Z');
	assert.equal(g.toClockodoDateTime('2026-07-01T14:00:00', 'Europe/Zurich'), '2026-07-01T12:00:00Z');
	assert.equal(g.toClockodoDateTime('2026-07-01', 'Europe/Zurich'), '2026-06-30T22:00:00Z');
	assert.equal(g.toClockodoDateTime('2026-03-29T03:30:00', 'Europe/Berlin'), '2026-03-29T01:30:00Z');
	assert.equal(g.toClockodoDateTime('2026-10-25T01:30:00', 'Europe/Berlin'), '2026-10-24T23:30:00Z');
	assert.equal(g.toClockodoDateTime('2026-11-03T13:30:00+0100', 'UTC'), '2026-11-03T12:30:00Z');
	assert.equal(g.toClockodoDateTime('', 'UTC'), undefined);
	assert.equal(g.toClockodoDate('2026-11-03T14:30:00+01:00'), '2026-11-03');
});

test('toClockodoBody resolves locators, formats dates, splits id lists and drops empty values', () => {
	assert.deepEqual(
		g.toClockodoBody(
			{
				name: 'Website',
				customersId: { __rl: true, mode: 'list', value: '42' },
				projectsId: { __rl: true, mode: 'list', value: '' },
				startDate: '2026-11-03T00:00:00.000+01:00',
				serviceAssignments: '3, 4,,x',
				note: '',
				billableDefault: false,
				additionalJson: '{"x": 1}',
			},
			{ dateFields: ['startDate'], idListFields: ['serviceAssignments'] },
		),
		{ name: 'Website', customers_id: 42, start_date: '2026-11-03', service_assignments: [3, 4], billable_default: false },
	);
});

test('buildBudget and splitBudget turn the flat budget fields into the budget object', () => {
	assert.equal(g.buildBudget({}), undefined);
	assert.equal(g.buildBudget({ budgetType: 'none' }), null);
	assert.deepEqual(g.buildBudget({ budgetType: 'money', budgetAmount: 5000, budgetHard: true }), {
		monetary: true,
		hard: true,
		amount: 5000,
	});
	const { rest, budget } = g.splitBudget({ name: 'X', budgetType: 'hours', budgetAmount: 40 });
	assert.deepEqual(rest, { name: 'X' });
	assert.deepEqual(budget, { monetary: false, hard: false, amount: 40 });
});

test('extractClockodoMessage reads the v2, v3/v4 and absence error formats', () => {
	assert.equal(
		g.extractClockodoMessage({
			response: { body: { errors: [{ type: 'Validation', message: 'Must not be empty', path: 'name' }] } },
		}),
		'name: Must not be empty',
	);
	assert.equal(
		g.extractClockodoMessage({ response: { body: { errors: [{ error: { message: 'Collides with absence 7' } }] } } }),
		'Collides with absence 7',
	);
	assert.equal(g.extractClockodoMessage({ cause: { response: { data: { error: { message: 'Not found' } } } } }), 'Not found');
	assert.equal(g.extractClockodoMessage({ response: { body: 'oops' } }), undefined);
});

test('rate limit wait uses Retry-After and is capped', () => {
	assert.equal(g.rateLimitWaitMs({ response: { headers: { 'retry-after': '3' } } }, 0), 3000);
	assert.equal(g.rateLimitWaitMs({ response: { headers: {} } }, 2), 4000);
	assert.equal(g.rateLimitWaitMs({ response: { headers: { 'retry-after': '600' } } }, 0), 60000);
	assert.equal(g.statusOf({ httpCode: '429' }), 429);
});

test('resolveLocatorValue, optionalId, parseIdList and unwrap', () => {
	assert.equal(g.resolveLocatorValue({ __rl: true, mode: 'list', value: '12' }), '12');
	assert.equal(g.resolveLocatorValue({ __rl: true, mode: 'list', value: '' }), undefined);
	assert.equal(g.optionalId({ __rl: true, mode: 'id', value: '7' }), 7);
	assert.equal(g.optionalId(''), undefined);
	assert.deepEqual(g.parseIdList(' 1, 2 ,,3 '), [1, 2, 3]);
	assert.deepEqual(g.parseIdList([7, '8']), [7, 8]);
	assert.deepEqual(g.unwrap({ data: { id: 1 } }), { id: 1 });
	assert.deepEqual(g.unwrap({ entry: { id: 2 } }, 'entry'), { id: 2 });
});

test('entryTypeFields sends the required fields of each entry type', () => {
	assert.deepEqual(
		entryTypeFields(
			'time',
			{ timeSince: '2026-11-03T08:00:00', timeUntil: '2026-11-03T12:00:00', servicesId: { __rl: true, value: '5' } },
			'Europe/Berlin',
		),
		{ time_since: '2026-11-03T07:00:00Z', time_until: '2026-11-03T11:00:00Z', services_id: 5 },
	);
	assert.deepEqual(entryTypeFields('lumpsumValue', { timeSince: '2026-11-03', servicesId: '5', lumpsum: 99.5 }, 'UTC'), {
		time_since: '2026-11-03T00:00:00Z',
		services_id: 5,
		lumpsum: 99.5,
	});
	assert.deepEqual(
		entryTypeFields('lumpsumService', { timeSince: '2026-11-03', lumpsumServicesId: '9', lumpsumServicesAmount: 3 }, 'UTC'),
		{ time_since: '2026-11-03T00:00:00Z', lumpsum_services_id: 9, lumpsum_services_amount: 3 },
	);
});

test('absence filter and year default', () => {
	assert.equal(yearOrCurrent(0, new Date('2026-05-01')), 2026);
	assert.equal(yearOrCurrent(2025), 2025);
	assert.deepEqual(absenceFilter(2026, { usersId: { __rl: true, value: '3' }, status: [1], type: [] }), {
		year: [2026],
		users_id: [3],
		teams_id: undefined,
		status: [1],
		type: undefined,
		users_active: undefined,
	});
});

test('webhook events, labels and subjects', () => {
	assert.equal(eventLabel('lump_sum_service.created'), 'Lump Sum Service Created');
	assert.equal(eventLabel('entry.stopped'), 'Time Entry Clock Stopped');
	for (const event of WEBHOOK_EVENTS) assert.ok(WEBHOOK_ENTITIES[event.split('.')[0]], event);
	assert.deepEqual(trigger.eventSubject({ event_name: 'entry.created', payload: { entry: { id: 11 } } }), {
		entity: 'entry',
		id: 11,
	});
	assert.deepEqual(
		trigger.eventSubject({ event_name: 'project.budget_notification', payload: { id: 5, type: 'projectBudget', threshold: 80 } }),
		{ entity: 'project', id: 5 },
	);
	assert.equal(trigger.isSelected('entry.created', ['*']), true);
	assert.equal(trigger.isSelected('entry.created', ['entry.updated']), false);
	assert.equal(trigger.tokensMatch('abc', 'abc'), true);
	assert.equal(trigger.tokensMatch('abc', 'abd'), false);
	assert.equal(trigger.tokensMatch('abc', undefined), false);
});

test('every operation has an action and every resource has operations', () => {
	const { properties } = new Clockodo().description;
	const resources = properties.find((property) => property.name === 'resource').options.map((option) => option.value);
	for (const resource of resources) {
		const operations = properties.filter(
			(property) => property.name === 'operation' && property.displayOptions?.show?.resource?.includes(resource),
		);
		assert.equal(operations.length, 1, resource);
		for (const option of operations[0].options) assert.ok(option.action, `${resource}.${option.value}`);
	}
});
