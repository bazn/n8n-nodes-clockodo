import { timingSafeEqual } from 'crypto';
import type {
	IDataObject,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { WEBHOOK_ENTITIES, WEBHOOK_EVENTS, eventLabel } from '../Clockodo/constants';
import { authenticationProperty } from '../Clockodo/descriptions/shared';
import { clockodoApiRequest, unwrap } from '../Clockodo/GenericFunctions';

/** Event name that marks the validation request Clockodo sends when a webhook is created or its URL changes. */
export const VALIDATION_EVENT = 'webhook.validation';

const eventOptions = [
	{ name: 'Any Event', value: '*', description: 'Every event the Clockodo webhook sends' },
	...WEBHOOK_EVENTS.map((event) => ({ name: eventLabel(event), value: event })).sort((a, b) =>
		a.name.localeCompare(b.name),
	),
];

export function tokensMatch(expected: string, actual: unknown): boolean {
	const a = Buffer.from(expected);
	const b = Buffer.from(typeof actual === 'string' ? actual : '');
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Entity and id an event is about: `{ payload: { entry: { id } } }`, or `{ payload: { id } }` for budget notifications. */
export function eventSubject(message: IDataObject): { entity?: string; id?: number } {
	const entity = String(message.event_name ?? '').split('.')[0];
	const payload = (message.payload ?? {}) as IDataObject;
	const spec = WEBHOOK_ENTITIES[entity];
	const nested = spec ? (payload[spec.payloadKey] as IDataObject | undefined) : undefined;
	const id = nested?.id ?? payload.id;
	return {
		entity: spec ? entity : undefined,
		id: id === undefined || id === null ? undefined : Number(id),
	};
}

/** Whether the event is one of the selected ones (`*` selects every event). */
export function isSelected(event: string, selected: string[]): boolean {
	return selected.includes('*') || selected.includes(event);
}

// Clockodo offers no API to register webhooks (they are created in the Clockodo UI), so there is no
// lifecycle to implement: the user registers the production URL and the token checks each request.
// eslint-disable-next-line @n8n/community-nodes/webhook-lifecycle-complete
export class ClockodoTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Clockodo Trigger',
		name: 'clockodoTrigger',
		icon: { light: 'file:../Clockodo/clockodo.svg', dark: 'file:../Clockodo/clockodo.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow when Clockodo sends a webhook event, e.g. a time entry was created or the clock was stopped',
		defaults: {
			name: 'Clockodo Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'clockodoApi',
				required: true,
				displayOptions: { show: { fetchRecord: [true], authentication: ['apiKey'] } },
			},
			{
				name: 'clockodoOAuth2Api',
				required: true,
				displayOptions: { show: { fetchRecord: [true], authentication: ['oAuth2'] } },
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Clockodo has no API for webhooks. Create the webhook in Clockodo under <b>Webhooks</b>: choose the event, paste the production URL above and enter the token below. Clockodo then sends a validation secret; it appears as an execution of this workflow (event "webhook.validation"). Enter it in Clockodo to activate the webhook.',
				name: 'setupNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				options: eventOptions,
				default: ['entry.created'],
				required: true,
				description:
					'Events that start the workflow. Clockodo sends the events chosen on its webhook; others are ignored here.',
			},
			{
				displayName: 'Token',
				name: 'token',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				description:
					'The token entered on the webhook in Clockodo. Requests with another token are rejected. Empty accepts every request.',
			},
			{
				displayName: 'Fetch Record',
				name: 'fetchRecord',
				type: 'boolean',
				default: true,
				description:
					'Whether to load the current record the event is about (time entry, absence, project, …) and return it as "record". Clockodo only sends its ID.',
			},
			{
				...authenticationProperty,
				displayOptions: { show: { fetchRecord: [true] } },
			},
		],
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = (this.getBodyData() ?? {}) as IDataObject;
		const response = this.getResponseObject();

		// Validation when the webhook is created in Clockodo: the secret must be entered there
		if (typeof body.secret === 'string' && body.event_name === undefined) {
			return {
				workflowData: [
					this.helpers.returnJsonArray({
						event_name: VALIDATION_EVENT,
						secret: body.secret,
						hint: 'Enter this secret on the webhook in Clockodo to activate it',
					}),
				],
			};
		}

		const token = String(this.getNodeParameter('token', '') ?? '');
		if (token && !tokensMatch(token, body.token)) {
			response.status(401).send('Invalid token');
			return { noWebhookResponse: true };
		}

		const event = String(body.event_name ?? '');
		if (!isSelected(event, this.getNodeParameter('events', []) as string[])) {
			return { webhookResponse: 'Ignored' };
		}

		// the shared token is not passed on to the workflow
		const output: IDataObject = { ...body };
		delete output.token;
		const { entity, id } = eventSubject(body);
		const spec = entity ? WEBHOOK_ENTITIES[entity] : undefined;
		if (
			this.getNodeParameter('fetchRecord', true) &&
			spec?.endpoint &&
			id !== undefined &&
			!event.endsWith('.deleted')
		) {
			try {
				output.record = unwrap(
					await clockodoApiRequest.call(this, 'GET', `${spec.endpoint}/${id}`),
					spec.responseKey,
				);
			} catch (error) {
				output.recordError = (error as Error).message;
			}
		}

		return { workflowData: [this.helpers.returnJsonArray(output)] };
	}
}
