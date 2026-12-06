# CodeNinjasUnityProjectBuilder
Tool that builds unity projects to a visible s3 link so parents are able to see their kids' progress.

## General Requirements

Every single part of the project uses nodejs. NodeJs is a runtime environment for JavaScript, the language that runs in your browser. NodeJs allows JavaScript to be ran outside of a browser and provides the ability to connect directly to the operating system. You must install node and npm. [You can find the download here](https://nodejs.org/en/download). This website provides a good reference for the tool as well.

We will be using **TypeScript**, a statically-typed superset of JavaScript. This allows you to catch mistakes early by virtue of the compiler. You can reference typescript [here](https://www.typescriptlang.org/docs/), you do not need to install anything extra.
 
All of the directories are set up. To do development, you need to cd into the directory and then run `npm i`. This will download all of the necessary dependencies as defined in each package.json. For example, running `cd api`, then `npm i` will download all of the dependencies for working on the API.

When you're ready to test, run `npm run dev` or `npm run start` depending on the project (you can see which specific script you use in your directory's package.json)

## API
The API acts as the entrypoint for the app. When a user wants to do anything that requires interacting with our resources, it asks the API to do it. Providing direct access to build storage, our database, or our servers is bad because it allows a malicious user to directly access our infrastructure. The API enforces things like authentication, authorization, business rules, and rate limits.

The API is based on a TypeScript-native framework called fastify. Fastify is a framework for creating quick and fast API's with high configurability and middleware pipelines. You can learn more about how to create a route in `api/src/routes/README/md`.

You can resource how to make a REST API [here:](https://www.geeksforgeeks.org/node-js/rest-api-introduction)

The API needs a few routes. Each route will have username and password passed in cookies (this isn't generally best practice, but more advanced authentication like JWT's or sessions are out of scope for this project):

The passed cookies are "username", which holds the ninja's first.last, "parent1Name", which holds the ninja's first parent name

`GET unity-build/user/me/projects` - Gets all projects
`POST unity-build/user/me/projects` - Creates a new project
```ts
// body
{
    projectName: string,
    fileName: string,
    fileSizeInBytes: number,
}
```
`POST unity-build/user/me/projects` - Edit an existing project
```ts
// body
{
    project
}