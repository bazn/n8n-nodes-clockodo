import type { IDataObject, IExecuteFunctions, IHttpRequestMethods } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { BASE_URL, clockodoApiRequest, parseJsonParameter } from '../GenericFunctions';

// ---------------------------------------------------------------- API request

export async function executeApiRequest(
	this: IExecuteFunctions,
	_operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const method = this.getNodeParameter('method', itemIndex) as IHttpRequestMethods;
	const endpoint = (this.getNodeParameter('endpoint', itemIndex) as string).trim();
	if (/^https?:\/\//i.test(endpoint) && !endpoint.startsWith(`${BASE_URL}/`)) {
		throw new NodeOperationError(this.getNode(), `The endpoint must be a path below ${BASE_URL}`, {
			itemIndex,
		});
	}
	const qs = parseJsonParameter.call(
		this,
		this.getNodeParameter('query', itemIndex, '{}'),
		'Query Parameters',
		itemIndex,
	);

	let body: IDataObject | undefined;
	if (['DELETE', 'POST', 'PUT'].includes(method)) {
		const raw = this.getNodeParameter('body', itemIndex, '') as unknown;
		if (typeof raw === 'object' && raw !== null) {
			body = raw as IDataObject;
		} else if (typeof raw === 'string' && raw.trim() !== '') {
			try {
				body = JSON.parse(raw) as IDataObject;
			} catch {
				throw new NodeOperationError(this.getNode(), '"Body" must be valid JSON', { itemIndex });
			}
		}
	}

	const response = (await clockodoApiRequest.call(this, method, endpoint, body, qs)) as unknown;
	const splitKey = String(this.getNodeParameter('splitKey', itemIndex, 'data') ?? '').trim();
	if (Array.isArray(response)) return response as IDataObject[];
	if (response && typeof response === 'object') {
		const nested = splitKey ? (response as IDataObject)[splitKey] : undefined;
		return Array.isArray(nested) ? (nested as IDataObject[]) : (response as IDataObject);
	}
	return { response: response ?? null } as IDataObject;
}
