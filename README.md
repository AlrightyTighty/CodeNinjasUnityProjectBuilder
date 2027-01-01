# CodeNinjasUnityProjectBuilder

Tool that builds unity projects to a visible s3 link so parents are able to see their kids' progress.

## General Requirements

Every single part of the project uses nodejs. NodeJs is a runtime environment for JavaScript, the language that runs in your browser. NodeJs allows JavaScript to be ran outside of a browser and provides the ability to connect directly to the operating system. You must install node and npm. [You can find the download here](https://nodejs.org/en/download). This website provides a good reference for the tool as well.

We will be using **TypeScript**, a statically-typed superset of JavaScript. This allows you to catch mistakes early by virtue of the compiler. You can reference typescript [here](https://www.typescriptlang.org/docs/), you do not need to install anything extra.

All of the directories are set up. To do development, you need to cd into the directory and then run `npm i`. This will download all of the necessary dependencies as defined in each package.json. For example, running `cd api`, then `npm i` will download all of the dependencies for working on the API.

To test if your code is sufficient before asking for a code review, you can run the tests I have left for you. To do this, run `npx vitest` after having installed the packages in your directory. This will run tests I wrote for you: some of them have to do with the helper function that I wrote, the others are currently failing. Once you have written the correct solution, all of the tests should pass. (This is known as red-green development, where we write tests that fail and then write the code to make them succeed. It's very good for making sure that written code matches expectations, and it ensures that our mental model can't drift as we implement!)

## Jobs

The architecture has simplified and there is only one job now: the ingestion job.

The point of this job is to handle what happens when the user uploads a file. The job, like everything else, is written in Typescript. For simplicity's sake, we will couple our code to infrastructure; that means you should write your code **as if it will run on the cloud**. Typically, in software engineering, you write your code againsts mocks and then swap in the real services at deploy time. This requires a lot of disicipline and software engineering knowledge, and I want to keep learning simple.

You will likely need `@aws-sdk/client-s3`, `@aws-sdk/client-sqs`, `@aws-sdk/client-ec2`, `@aws-sdk/client-lambda` to interface with the necessary AWS resources. You can look up the documentation for all of these modules online.

This job will be invoked by the S3 Object Created EventBridge notification. Here you can find information of what the event's payload looks like: [link](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ev-events.html#:~:text=to%20Amazon%20EventBridge.-,Object%20created,-%7B%0A%20%20%22version%22)

This code will be executing within the context of a lambda function. A lambda function is a small piece of code that runs, assumes a role in AWS, does its job, and then its environment is torn down. This makes it very good for simple jobs like this one. A lambda has an entrypoint, which by default is a function with the definition `handler(event, context)`. You define this function and write the code that will run inside it. Once this function exits, the lambda will be torn down, and the next job will run on a fresh version of the lambda.

I have left comments in the file to describe the step-by-step process of what the handler should do. Read it in `ingestion-lambda`

### Helpful docs

**Start here**

- [How to use promises (async/await)](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Async_JS/Promises): read the "async and await" section
- [Working with JSON](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/JSON): for turning your message into a string

**For the handler**

- [Lambda handlers in Node.js](https://docs.aws.amazon.com/lambda/latest/dg/nodejs-handler.html)
- [SQS SendMessage example](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/example_sqs_SendMessage_section.html): find the "SDK for JavaScript (v3)" example

**Optional**

- [SQS client reference](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/clients/client-sqs/modules.html): every command and type
- [DynamoDB document client](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrate-dynamodb-doc-client.html): how the provided save helper works

## Git Basics

Git is the most popular version control software in the world. It's free and open source and the gold standard.

Git sees changes in the forms of commits. A commit is a named group of changes. Your codebase's history is tracked as a series of chronological commits.

To commit something, first you must track it. You do this through `git add (pathspec)`. If you want to track everything you've done so far, use `git add .` while in the directory you're working on.

Once your changes are tracked, you create a commit for those changes by doing `git commit -m "message"`.

We are using GitHub, a platform that lets you store git repositories for free. To get your commit onto github, you have to push it there. `git push`

To make sure we do not overwrite each others' work, we will be using branches. Branches serve as parallel copies of the codebase that can be worked on and then merged into the main branch. To create a branch, you will run `git checkout -b branch-name`. To keep things simple, we will all work on one branch with our first name on it. For example, I will use `git checkout -b josh` when working on my code. When pushing from your new branch for the first time, you need to instruct git that a new branch should also be created on github. You do this by adding `-u origin {branch-name}`. So on my first push, I would run `git push -u origin josh`.

Whenever you have finished your code, message me and I will take a look at your branch. If I think your code is sufficient, I will merge it into main.
