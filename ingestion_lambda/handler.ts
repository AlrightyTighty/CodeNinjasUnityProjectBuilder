import * as lambda from '@aws-sdk/client-lambda'
import * as sqs from '@aws-sdk/client-sqs'
import * as ec2 from '@aws-sdk/client-ec2'
import * as s3 from '@aws-sdk/client-s3'
import * as dynamodb from '@aws-sdk/lib-dynamodb'
import type { S3Handler, S3Event } from 'aws-lambda'
import { BuildState, type Build } from '@cn-unity-builder/shared'
import { table } from 'node:console'

const dynamodbDocumentClient = dynamodb.DynamoDBDocumentClient.from({})
const tableName = process.env.TABLE_NAME


const sqsClient = new sqs.SQSClient();
const queueUrl = process.env.QUEUE_URL

/** 
 * This is a helper function that you can use to save data to our database. Given to you so that you don't have to learn about dynamodb too much.
 * 
 * @param zipKey - The full key of the object. Key must be in the form {ninjaLogin}/{buildId}/file.zip
 * @returns The build model created from saving.
 * @example
 * ```ts
 * const record: S3EventRecord
 * 
 * const build = await saveEventToDatabase(record.s3.object.key)
 * ```
 * 
*/
const saveEventToDatabase = async function (zipKey: string): Promise<Build>
{
    // If you're reading this code, I want to make clear this is NOT how you would normally do this.
    // Normally, for strings like this, you would use a schema to make sure that the string matches exactly what you want.
    // This is a small project and we are a close team, and I doubt this will be touched much
    // so the benefit of setting up a schema and enforcing it is smaller than the work it would take to do.

    const decodedKey = decodeURIComponent(zipKey.replace(/\+/g, " "))
    const keyParts = decodedKey.split("/")
    const [ninjaLogin, buildId] = keyParts

    if (keyParts.length !== 3 || !ninjaLogin || !buildId)
    {
        throw new Error(`Invalid key "${decodedKey}". Expected {ninjaLogin}/{buildId}/file.zip`)
    }

    const build: Build = {
        pk1: `NINJA#${ninjaLogin}`,
        sk1: `BUILD#${buildId}`,
        ninjaLogin,
        buildId,
        zipKey: decodedKey,
        buildState: BuildState.QUEUED,
    }

    const params: dynamodb.PutCommandInput = {
        TableName: tableName,
        Item: build,
    }

    const command = new dynamodb.PutCommand(params);
    await dynamodbDocumentClient.send(command);

    return build
}

export const handler: S3Handler = async function (event: S3Event) {

    // the lambda could, in some cases, handle multiple uploads at once.
    // we iterate over event.Records to handle each of the events.
    for (const record of event.Records)
    {
        // Goal: when a zip is uploaded, record the build and tell the builder about it.
        //
        // 1. Find the object key. (Hint: console.log the record, or hover over its type.)
        // 2. Save the build with saveEventToDatabase. It's async, so you need `await`.
        //    Look at what it returns, because you'll need it for step 3.
        // 3. Send a message to the SQS queue, which is a to-do list the builder reads from.
        //    - The message should contain { ninjaLogin, buildId }
        //    - SQS only accepts strings. How do you turn an object into JSON text?
        //    - Look up sqs.SendMessageCommand. It needs a QueueUrl and a MessageBody.
        //    - Creating a command doesn't send it. sqsClient.send() does.
    }
}