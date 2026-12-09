import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	executeCustomer,
	executeLumpSumService,
	executeProject,
	executeService,
	executeSubproject,
} from './actions/masterData';
import { executeApiRequest } from './actions/other';
import {
	executeAbsence,
	executeTeam,
	executeUser,
	executeUserReport,
	executeWorkTime,
} from './actions/staff';
import { executeClock, executeEntry } from './actions/time';
import {
	customerDescription,
	lumpSumServiceDescription,
	projectDescription,
	serviceDescription,
	subprojectDescription,
} from './descriptions/MasterDataDescriptions';
import { apiRequestDescription } from './descriptions/OtherDescriptions';
import { authenticationProperty, clockodoCredentials } from './descriptions/shared';
import {
	absenceDescription,
	teamDescription,
	userDescription,
	userReportDescription,
	workTimeDescription,
} from './descriptions/StaffDescriptions';
import { clockDescription, entryDescription } from './descriptions/TimeDescriptions';
import { listSearch, loadOptions } from './methods';

type Executor = (
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
) => Promise<IDataObject | IDataObject[]>;

const EXECUTORS: Record<string, Executor> = {
	absence: executeAbsence,
	apiRequest: executeApiRequest,
	clock: executeClock,
	customer: executeCustomer,
	entry: executeEntry,
	lumpSumService: executeLumpSumService,
	project: executeProject,
	service: executeService,
	subproject: executeSubproject,
	team: executeTeam,
	user: executeUser,
	userReport: executeUserReport,
	workTime: executeWorkTime,
};

export class Clockodo implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Clockodo',
		name: 'clockodo',
		icon: { light: 'file:clockodo.svg', dark: 'file:clockodo.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Track time, clock in and out, and manage customers, projects, services, absences and co-workers in Clockodo',
		defaults: {
			name: 'Clockodo',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: clockodoCredentials,
		properties: [
			authenticationProperty,
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Absence',
						value: 'absence',
						description: 'Holidays, sick days and other absences',
					},
					{
						name: 'API Request',
						value: 'apiRequest',
						description: 'Call any Clockodo endpoint with this credential',
					},
					{ name: 'Clock', value: 'clock', description: 'Start and stop the stopwatch' },
					{ name: 'Co-Worker', value: 'user', description: 'Users of the Clockodo account' },
					{
						name: 'Co-Worker Report',
						value: 'userReport',
						description: 'Target and actual hours, overtime, holidays',
					},
					{ name: 'Customer', value: 'customer' },
					{
						name: 'Lump Sum Service',
						value: 'lumpSumService',
						description: 'Services billed per unit',
					},
					{ name: 'Project', value: 'project' },
					{ name: 'Service', value: 'service', description: 'Activities time is booked on' },
					{ name: 'Subproject', value: 'subproject' },
					{ name: 'Team', value: 'team' },
					{ name: 'Time Entry', value: 'entry', description: 'Booked times and lump sums' },
					{ name: 'Work Time', value: 'workTime', description: 'Work time intervals per day' },
				],
				default: 'entry',
			},
			...clockDescription,
			...entryDescription,
			...customerDescription,
			...projectDescription,
			...subprojectDescription,
			...serviceDescription,
			...lumpSumServiceDescription,
			...absenceDescription,
			...teamDescription,
			...userDescription,
			...workTimeDescription,
			...userReportDescription,
			...apiRequestDescription,
		],
	};

	methods = { listSearch, loadOptions };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const executor = EXECUTORS[resource];
				if (!executor) {
					throw new NodeOperationError(this.getNode(), `Unsupported resource "${resource}"`, {
						itemIndex,
					});
				}
				const result = await executor.call(this, operation, itemIndex);
				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(result), {
						itemData: { item: itemIndex },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(
						this.getNode(),
						error.errorResponse ?? (error as unknown as JsonObject),
						{
							message: error.message,
							description: error.description ?? undefined,
							httpCode: error.httpCode ?? undefined,
							itemIndex,
						},
					);
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, {
						description: error.description ?? undefined,
						itemIndex,
					});
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}
