import * as path from "path";

const config = {
  pathToApiEntry: path.join(__dirname, "../api/src/lambda.ts"),
  pathToApiRoute: path.join(__dirname, "../api"),
  pathToIngestionJobEntry: path.join(__dirname, "../ingestion_lambda/src/handler.ts"),
  pathToIngestionJobRoot: path.join(__dirname, "../ingestion_lambda"),
  pathToServerDirectory: path.join(__dirname, "../server"),
  tlsCertificateArn: "arn:aws:acm:us-east-2:289865616099:certificate/5bf4d93f-b958-4ba7-ad98-075e66845747",
  domain: "api.codeninjaswestkaty.com",
  apiDomainMappingKey: "unity-build",
};

export default config;
