import { describe, it, beforeEach, expect, vi } from "vitest";
import { saveEventToDatabase, handler } from "../src/handler.js";
import { mockClient } from "aws-sdk-client-mock";
import {
	DynamoDBDocumentClient,
	DynamoDBDocumentClientCommand,
	PutCommand
} from "@aws-sdk/lib-dynamodb";
import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { type PutCommandInput } from "@aws-sdk/lib-dynamodb";
import { BuildState, type Build } from "@cn-unity-builder/shared";
import { PutItemCommand } from "@aws-sdk/client-dynamodb";

const mockDdbClient = mockClient(DynamoDBDocumentClient);
const mockSqsClient = mockClient(SQSClient);

const mockNinjaLogin = "john.doe";
const mockBuildId = "11111111-1111-4111-8111-111111111111";

const { mockTableName, mockQueueUrl } = vi.hoisted(() => {
	const mockTableName = "build-table";
	const mockQueueUrl = "https://amazonaws.com";

	process.env.TABLE_NAME = mockTableName;
	process.env.QUEUE_URL = mockQueueUrl;

	return { mockTableName, mockQueueUrl };
});

const mockValidZipKey = encodeURIComponent(
	`${mockNinjaLogin}/${mockBuildId}/file.zip`
);
const expectedBuild: Build = {
	pk1: "NINJA#" + mockNinjaLogin,
	sk1: "BUILD#" + mockBuildId,
	ninjaLogin: mockNinjaLogin,
	buildId: mockBuildId,
	zipKey: `${mockNinjaLogin}/${mockBuildId}/file.zip`,
	buildState: BuildState.QUEUED
};

describe(saveEventToDatabase, () => {
	beforeEach(async () => {
		mockDdbClient.reset();
	});

	it("successfully saves when a valid object key is provided", async () => {
		await expect(saveEventToDatabase(mockValidZipKey)).resolves.toEqual(
			expectedBuild
		);

		const expectedInput: PutCommandInput = {
			TableName: mockTableName,
			Item: expectedBuild
		};

		expect(mockDdbClient).toHaveReceivedCommandExactlyOnceWith(
			PutCommand,
			expectedInput
		);
	});

	it("throws when given path with bucket", async () => {
		const testInvalidZipKey = `bucket-name/${mockNinjaLogin}/${mockBuildId}/file.zip`;

		await expect(saveEventToDatabase(testInvalidZipKey)).rejects.throws(
			Error,
			`Invalid key "${testInvalidZipKey}". Expected {ninjaLogin}/{buildId}/file.zip`
		);
		expect(mockDdbClient).not.toHaveReceivedAnyCommand();
	});

	it("Throws when DynamoDB is down", async () => {
		mockDdbClient.on(PutCommand).rejects(new Error("DynamoDB is down"));

		await expect(saveEventToDatabase(mockValidZipKey)).rejects.toThrow(
			"DynamoDB is down"
		);
	});
});

describe(handler, () => {
	const mockValidPayload = {
		Records: [
			{
				eventVersion: "2.1",
				eventSource: "aws:s3",
				awsRegion: "us-east-1",
				eventTime: "2026-12-31T23:39:00.000Z",
				eventName: "ObjectCreated:Put",
				userIdentity: {
					principalId: "AWS:EXAMPLE"
				},
				requestParameters: {
					sourceIPAddress: "127.0.0.1"
				},
				responseElements: {
					"x-amz-request-id": "EXAMPLE123456789",
					"x-amz-id-2":
						"EXAMPLE123/5678abcdefghijklambdaisawesome/mnopqrstuvwxyzABCDEFGH"
				},
				s3: {
					s3SchemaVersion: "1.0",
					configurationId: "testConfigRule",
					bucket: {
						name: "my-test-bucket",
						ownerIdentity: {
							principalId: "EXAMPLE"
						},
						arn: "arn:aws:s3:::my-test-bucket"
					},
					object: {
						key: mockValidZipKey,
						size: 1024,
						eTag: "0123456789abcdef0123456789abcdef",
						sequencer: "0A1B2C3D4E5F678901"
					}
				}
			}
		]
	};

	beforeEach(() => {
		mockDdbClient.reset();
		mockSqsClient.reset();
	});

	it("Takes a s3 object created payload for a valid unity build project, saves the build to the database, and queues the build.", async () => {
		await handler(mockValidPayload);

		expect(mockDdbClient).toHaveReceivedCommandExactlyOnceWith(PutCommand, {
			TableName: mockTableName,
			Item: expectedBuild
		});

		const sendMessageCalls = mockSqsClient.commandCalls(SendMessageCommand);
		expect(sendMessageCalls).toHaveLength(1);

		const input = sendMessageCalls[0]!.args[0].input;
		expect(input.QueueUrl).toBe(mockQueueUrl);
		expect(JSON.parse(input.MessageBody!)).toEqual({
			ninjaLogin: mockNinjaLogin,
			buildId: mockBuildId
		});
	});

	it("Successfully processes batched records in order", async () => {
		const mockNinjaLogin2 = "jane.doe";
		const mockBuildId2 = "22222222-2222-2222-2222-222222222222";
		const mockValidZipKey2 =
			"jane.doe/22222222-2222-2222-2222-222222222222/file.zip";
		const mockValidBatchPayload = {
			Records: [
				{
					eventVersion: "2.1",
					eventSource: "aws:s3",
					awsRegion: "us-east-1",
					eventTime: "2026-12-31T23:39:00.000Z",
					eventName: "ObjectCreated:Put",
					userIdentity: {
						principalId: "AWS:EXAMPLE"
					},
					requestParameters: {
						sourceIPAddress: "127.0.0.1"
					},
					responseElements: {
						"x-amz-request-id": "EXAMPLE123456789",
						"x-amz-id-2":
							"EXAMPLE123/5678abcdefghijklambdaisawesome/mnopqrstuvwxyzABCDEFGH"
					},
					s3: {
						s3SchemaVersion: "1.0",
						configurationId: "testConfigRule",
						bucket: {
							name: "my-test-bucket",
							ownerIdentity: {
								principalId: "EXAMPLE"
							},
							arn: "arn:aws:s3:::my-test-bucket"
						},
						object: {
							key: mockValidZipKey,
							size: 1024,
							eTag: "0123456789abcdef0123456789abcdef",
							sequencer: "0A1B2C3D4E5F678901"
						}
					}
				},
				{
					eventVersion: "2.1",
					eventSource: "aws:s3",
					awsRegion: "us-east-1",
					eventTime: "2026-12-31T23:40:00.000Z",
					eventName: "ObjectCreated:Put",
					userIdentity: {
						principalId: "AWS:EXAMPLE"
					},
					requestParameters: {
						sourceIPAddress: "127.0.0.1"
					},
					responseElements: {
						"x-amz-request-id": "EXAMPLE123456789",
						"x-amz-id-2":
							"EXAMPLE123/5678abcdefghijklambdaisawesome/mnopqrstuvwxyzABCDEFGH"
					},
					s3: {
						s3SchemaVersion: "1.0",
						configurationId: "testConfigRule",
						bucket: {
							name: "my-test-bucket",
							ownerIdentity: {
								principalId: "EXAMPLE"
							},
							arn: "arn:aws:s3:::my-test-bucket"
						},
						object: {
							key: mockValidZipKey2,
							size: 1024,
							eTag: "0123456789abcdef0123456789abcdef",
							sequencer: "0A1B2C3D4E5F678901"
						}
					}
				}
			]
		};

		const expectedBuild2: Build = {
			pk1: "NINJA#" + mockNinjaLogin2,
			sk1: "BUILD#" + mockBuildId2,
			ninjaLogin: mockNinjaLogin2,
			buildId: mockBuildId2,
			zipKey: mockValidZipKey2,
			buildState: BuildState.QUEUED
		};

		await handler(mockValidBatchPayload);

		const putInputs = mockDdbClient
			.commandCalls(PutCommand)
			.map((call) => call.args[0].input);
		expect(putInputs).toEqual([
			{ TableName: mockTableName, Item: expectedBuild },
			{ TableName: mockTableName, Item: expectedBuild2 }
		]);

		const sentMessages = mockSqsClient
			.commandCalls(SendMessageCommand)
			.map((call) => ({
				queueUrl: call.args[0].input.QueueUrl,
				body: JSON.parse(call.args[0].input.MessageBody!)
			}));
		expect(sentMessages).toEqual([
			{
				queueUrl: mockQueueUrl,
				body: { ninjaLogin: mockNinjaLogin, buildId: mockBuildId }
			},
			{
				queueUrl: mockQueueUrl,
				body: { ninjaLogin: mockNinjaLogin2, buildId: mockBuildId2 }
			}
		]);
	});

	it("Throws when SQS is down", async () => {
		mockSqsClient.on(SendMessageCommand).rejects(new Error("SQS is down"));

		await expect(handler(mockValidPayload)).rejects.toThrow("SQS is down");
	});

	it("Throws when DynamoDB is down", async () => {
		mockDdbClient.on(PutCommand).rejects(new Error("DynamoDB is down"));

		await expect(handler(mockValidPayload)).rejects.toThrow(
			"DynamoDB is down"
		);
	});
});
